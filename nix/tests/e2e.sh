# End-to-end scenario against a freshly installed ATACCothèque.
# Shared by the package test (./package.nix) and the NixOS tests (./nixos).
#
# Usage: ataccotheque-e2e <base url>
# Leaves one verified past exam behind and prints its public path.

base_url=${1:?usage: ataccotheque-e2e <base url>}
api=$base_url/api
new_password=correct-horse-battery

# Left behind on purpose: the build sandbox and the VMs are thrown away.
work_dir=$(mktemp -d)
cookies=$work_dir/cookies

step() { echo "--- $*" >&2; }
fail() {
  echo "FAILED: $*" >&2
  exit 1
}

request() { curl --silent --show-error --cookie "$cookies" --cookie-jar "$cookies" "$@"; }
get() { request --fail-with-body "$api$1"; }
send() { request --fail-with-body --request "$1" --json "$3" "$api$2" "${@:4}"; }
status() { request --output /dev/null --write-out '%{http_code}' "$@"; }

expect_status() {
  local expected=$1 actual
  shift
  actual=$(status "$@")
  [[ $actual == "$expected" ]] || fail "expected HTTP $expected, got $actual: $*"
}

wait_for() {
  local description=$1
  shift
  for _ in $(seq 60); do
    if "$@"; then return; fi
    sleep 1
  done
  fail "timeout while waiting for $description"
}

is_healthy() { curl --silent --fail --output /dev/null "$api/health"; }
totp() { oathtool --totp --base32 "$totp_secret"; }

step "server is healthy"
wait_for "the server" is_healthy

step "frontend"
index=$(request --fail "$base_url/")
[[ $index == *'<div id="root">'* ]] || fail "index.html is not served"
[[ $(request --fail "$base_url/admin/exams") == "$index" ]] || fail "no fallback to index.html"
script=$(grep -oE '/assets/[^"]+\.js' <<<"$index")
headers=$(request --fail --head "$base_url$script")
[[ $headers == *immutable* ]] || fail "assets are not cached"
expect_status 404 "$base_url/assets/missing.js"
expect_status 404 "$api/missing"

step "only the search is exposed from Meilisearch"
expect_status 404 "$base_url/meili/keys"
expect_status 404 "$base_url/meili/indexes"

step "first login: password change and 2FA setup"
expect_status 401 "$api/export"
headers=$(send POST /user/login '{"username":"admin","password":"admin"}' --dump-header - --output /dev/null)
for attribute in Secure HttpOnly SameSite=Strict "Path=/api/"; do
  [[ $headers == *"; $attribute"* ]] || fail "session cookie without $attribute: $headers"
done
send PUT /auth-methods/password \
  "$(jq -n --arg new "$new_password" '{oldPassword: "admin", newPassword: $new}')" >/dev/null
totp_secret=$(send POST /auth-methods/totp/init '{}' | jq -er .secret)
send POST /auth-methods/totp/verify "$(jq -n --arg code "$(totp)" '{code: $code}')" >/dev/null

step "logout, then login with 2FA"
send POST /user/logout '{}' >/dev/null
expect_status 401 "$api/user/verify"
send POST /user/login "$(jq -n --arg password "$new_password" '{username: "admin", password: $password}')" |
  jq -e .requiresTwoFactor >/dev/null || fail "2FA is not required"
expect_status 401 "$api/user/verify"
send POST /user/2fa/verify "$(jq -n --arg code "$(totp)" '{code: $code}')" >/dev/null
get /user/verify | jq -e '.username == "admin"' >/dev/null || fail "not logged in"

step "passkeys and 2FA"
get /auth-methods | jq -e '.passkeys == [] and .totp.enabled and .totp.backupCodesLeft == 10 and .recentLogin' \
  >/dev/null || fail "wrong authentication methods"
send POST /auth-methods/passkeys/options '{}' |
  jq -e '.authenticatorSelection.userVerification == "required"' >/dev/null || fail "no passkey options"
expect_status 400 --request PUT --json '{"oldPassword":"wrong","newPassword":"another-password"}' "$api/auth-methods/password"
# The last way to log in cannot be removed
expect_status 409 --request DELETE "$api/auth-methods/totp"

step "sessions"
get /sessions | jq -e 'length == 1 and .[0].current' >/dev/null || fail "the logout did not close the first session"
cp "$cookies" "$work_dir/closed"
send DELETE /sessions '{}' >/dev/null
expect_status 401 "$api/user/verify"
expect_status 401 --cookie "$work_dir/closed" "$api/user/verify"
send POST /user/login "$(jq -n --arg password "$new_password" '{username: "admin", password: $password}')" >/dev/null
send POST /user/2fa/verify "$(jq -n --arg code "$(totp)" '{code: $code}')" >/dev/null

step "course setup"
id_of() { get "$1" | jq -er --arg name "$2" 'first(.. | objects | select(.name? == $name) | .id)'; }
send POST /major '{"name":"Informatique","icon":"Book"}' >/dev/null
major=$(id_of /major Informatique)
send POST /level '{"name":"L3"}' >/dev/null
level=$(id_of /level L3)
send POST /examType '{"name":"Examen"}' >/dev/null
exam_type=$(id_of /examType Examen)
send POST /parcours "$(jq -n --argjson major "$major" '{name: "Informatique générale", majorIds: [$major]}')" >/dev/null
parcours=$(id_of /parcours "Informatique générale")
send POST "/parcours/$parcours/levels/$level" '{}' >/dev/null
send POST /course "$(jq -n --argjson level "$level" --argjson parcours "$parcours" --argjson type "$exam_type" \
  '{name: "Compilation", aliases: "", semestre: 5, levelId: $level, parcoursIds: [$parcours], examTypeIds: [$type]}')" >/dev/null
course=$(id_of /course Compilation)

step "upload of a past exam"
cat >"$work_dir/exam.pdf" <<'PDF'
%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>
endobj
trailer
<< /Root 1 0 R /Size 4 >>
%%EOF
PDF
exam_fields=(--form "courseId=$course" --form "examTypeId=$exam_type" --form year=2026)
exam=$(request --fail-with-body "${exam_fields[@]}" \
  --form "file=@$work_dir/exam.pdf;type=application/pdf" "$api/pastExam/upload")
exam_id=$(jq -er .data.id <<<"$exam")
# The stored path must not depend on the installation
jq -e '.data.path | startswith("files/")' <<<"$exam" >/dev/null || fail "absolute path in database: $exam"

public_file=/pastExam/public/$exam_id/file
is_pdf() { [[ $(head --bytes 4 "$1") == %PDF ]]; }
expect_status 404 "$api$public_file"
request --fail "$api/pastExam/adminFile/$exam_id" --output "$work_dir/admin.pdf"
is_pdf "$work_dir/admin.pdf" || fail "the admin cannot read the file"

step "validation of the past exam"
request --fail-with-body --request PUT "${exam_fields[@]}" --form "examId=$exam_id" \
  --form 'annexes_metadata=[]' "$api/pastExam/updateAnnale" >/dev/null

is_public() {
  curl --silent --fail "$api$public_file" --output "$work_dir/public.pdf" && is_pdf "$work_dir/public.pdf"
}
is_public || fail "the file is not public"
headers=$(curl --silent --fail --head "$api$public_file")
[[ ${headers,,} == *'content-type: application/pdf'* ]] || fail "wrong content type: $headers"
expect_status 206 --range 0-3 "$api$public_file"

step "compression of a heavy past exam"
# One page with an uncompressed image of 1 MB
{
  cat <<'PDF'
%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 600] /Resources << /XObject << /Scan 4 0 R >> >> >>
endobj
4 0 obj
<< /Type /XObject /Subtype /Image /Width 600 /Height 600 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length 1080000 >>
stream
PDF
  head --bytes 1080000 /dev/zero
  printf '\nendstream\nendobj\ntrailer\n<< /Root 1 0 R /Size 5 >>\n%%%%EOF\n'
} >"$work_dir/heavy.pdf"
heavy_id=$(request --fail-with-body "${exam_fields[@]}" \
  --form "file=@$work_dir/heavy.pdf;type=application/pdf" "$api/pastExam/upload" | jq -er .data.id)
request --fail "$api/pastExam/adminFile/$heavy_id" --output "$work_dir/stored.pdf"
is_pdf "$work_dir/stored.pdf" || fail "the compressed file is not a PDF"
[[ $(stat --format %s "$work_dir/stored.pdf") -lt 100000 ]] || fail "the upload was not compressed"
request --fail-with-body --request DELETE "$api/pastExam/$heavy_id" >/dev/null

step "search"
is_indexed() {
  curl --silent --json '{"q":"compil"}' "$base_url/meili/indexes/exams/search" |
    jq -e --argjson id "$exam_id" 'any(.hits[]?; .id == $id)' >/dev/null
}
wait_for "the search index" is_indexed

step "backup and restore"
send POST /export '{}' >/dev/null
has_export() { get /export | jq -e '.[0].status == "SUCCESS"' >/dev/null; }
wait_for "the export" has_export
export_id=$(get /export | jq -er '.[0].id')

request --fail-with-body --request DELETE "$api/pastExam/$exam_id" >/dev/null
if is_public; then fail "the deleted exam is still public"; fi

send POST "/export/$export_id/import" '{}' >/dev/null
import_finished() {
  import_state=$(get /export/import-status)
  [[ $(jq -r .status <<<"$import_state") != RUNNING ]]
}
wait_for "the restore" import_finished
[[ $(jq -r .status <<<"$import_state") == SUCCESS ]] || fail "restore: $import_state"
is_public || fail "the file was not restored"
wait_for "the search index after the restore" is_indexed

step "all good"
echo "/api$public_file"
