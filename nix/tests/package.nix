# Runs the packages against a real PostgreSQL and Meilisearch in the build sandbox.
{
  stdenvNoCC,
  backend,
  curl,
  e2e,
  frontend,
  meilisearch,
  postgresql,
  postgresqlTestHook,
  writableTmpDirAsHomeHook,
}:

stdenvNoCC.mkDerivation {
  name = "ataccotheque-package-test";

  dontUnpack = true;
  dontBuild = true;
  doCheck = true;

  nativeCheckInputs = [
    backend
    curl
    e2e
    meilisearch
    postgresql
    postgresqlTestHook
    writableTmpDirAsHomeHook
  ];

  env = {
    PGDATABASE = "ataccotheque";
    PGUSER = "ataccotheque";

    API_PREFIX = "/api";
    CLIENT_DIR = "${frontend}";
    CORS_ORIGIN = "http://localhost:3000";
    HOST = "127.0.0.1";
    JWT_SECRET = "not-a-secret";
    MEILI_HOST = "http://127.0.0.1:7700";
    MEILI_MASTER_KEY = "not-a-secret-master-key";
    PORT = "3000";
    TRUST_PROXY = "false";
    WEBAUTHN_ORIGIN = "http://localhost:3000";
    WEBAUTHN_RP_ID = "localhost";
  };

  checkPhase = ''
    runHook preCheck

    export DATABASE_URL="postgresql://$PGUSER@localhost/$PGDATABASE?host=$PGHOST"
    export FILES_DIR=$NIX_BUILD_TOP/files
    export EXPORT_DIR=$NIX_BUILD_TOP/export

    MEILI_NO_ANALYTICS=true meilisearch --db-path "$NIX_BUILD_TOP/meilisearch" &
    meilisearch_pid=$!
    curl --silent --fail --retry 30 --retry-delay 1 --retry-connrefused "$MEILI_HOST/health"

    # A missing variable must stop the server.
    output=$(env --unset=JWT_SECRET timeout 10 ataccotheque-server 2>&1 || true)
    [[ $output == *"JWT_SECRET is not defined"* ]]

    ataccotheque-migrate
    ataccotheque-seed
    # Both run at every start of the service, so they must be idempotent.
    ataccotheque-migrate
    ataccotheque-seed

    ataccotheque-server &
    server_pid=$!

    ataccotheque-e2e http://localhost:3000

    kill $server_pid $meilisearch_pid

    runHook postCheck
  '';

  installPhase = ''
    touch $out
  '';
}
