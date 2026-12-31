# Downloads the node_modules described by a bun.lock.
#
# The hash has to be updated whenever bun.lock changes: set it to
# lib.fakeHash, build, and copy the hash printed by Nix.
{
  lib,
  stdenvNoCC,
  bun,
  writableTmpDirAsHomeHook,
}:

{
  pname,
  version,
  # Directory containing package.json and bun.lock
  root,
  hash,
}:

stdenvNoCC.mkDerivation {
  pname = "${pname}-node-modules";
  inherit version;

  src = lib.fileset.toSource {
    inherit root;
    fileset = lib.fileset.unions [
      (root + "/package.json")
      (root + "/bun.lock")
    ];
  };

  nativeBuildInputs = [
    bun
    writableTmpDirAsHomeHook
  ];

  impureEnvVars = lib.fetchers.proxyImpureEnvVars;

  dontConfigure = true;

  # Every CPU is fetched so that the hash is the same on all systems.
  buildPhase = ''
    runHook preBuild

    bun install \
      --frozen-lockfile \
      --ignore-scripts \
      --no-progress \
      --os=linux \
      --cpu='*'

    runHook postBuild
  '';

  installPhase = ''
    runHook preInstall

    cp -R node_modules $out

    runHook postInstall
  '';

  # A fixed-output derivation must not reference the store.
  dontFixup = true;

  outputHash = hash;
  outputHashMode = "recursive";
}
