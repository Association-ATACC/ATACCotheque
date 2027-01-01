{
  lib,
  stdenvNoCC,
  fetchBunModules,
  bun,
  gnutar,
  gzip,
  makeBinaryWrapper,
  openssl,
  prisma-engines_7,
  prisma_7,
  qpdf,
  writableTmpDirAsHomeHook,
}:
let
  root = ../../app/server;
in
stdenvNoCC.mkDerivation (finalAttrs: {
  pname = "ataccotheque-backend";
  inherit (lib.importJSON (root + "/package.json")) version;

  src = lib.fileset.toSource {
    inherit root;
    fileset = lib.fileset.unions [
      (root + "/package.json")
      (root + "/tsconfig.json")
      (root + "/prisma/migrations")
      (root + "/prisma/schema.prisma")
      (lib.fileset.fileFilter (file: file.hasExt "ts") root)
    ];
  };

  nodeModules = fetchBunModules {
    inherit (finalAttrs) pname version;
    inherit root;
    hash = "sha256-6/y2YtjaDwg2ZfK1E30WSKwSCg1orX2v5hVLlLcPJSI=";
  };

  nativeBuildInputs = [
    bun
    makeBinaryWrapper
    writableTmpDirAsHomeHook
  ];

  env = {
    CHECKPOINT_DISABLE = "1";
    # Required by prisma.config.ts, but "prisma generate" does not connect to it.
    DATABASE_URL = "postgresql://localhost/unused";
    # Without this, Prisma tries to download its engine.
    PRISMA_SCHEMA_ENGINE_BINARY = lib.getExe prisma-engines_7;
  };

  configurePhase = ''
    runHook preConfigure

    cp -R $nodeModules node_modules
    chmod -R u+w node_modules

    runHook postConfigure
  '';

  # The bundles contain all their dependencies: node_modules is not needed at runtime.
  # NODE_ENV is set explicitly because Bun would otherwise hardcode "development",
  # which disables the Secure flag of the cookies.
  buildPhase = ''
    runHook preBuild

    bun node_modules/prisma/build/index.js generate
    bun node_modules/typescript/bin/tsc --noEmit
    bun build app.ts prisma/seed.ts \
      --target=bun \
      --outdir=dist \
      --define 'process.env.NODE_ENV="production"'

    runHook postBuild
  '';

  doCheck = true;

  checkPhase = ''
    runHook preCheck

    bun test

    runHook postCheck
  '';

  installPhase = ''
    runHook preInstall

    share=$out/share/ataccotheque
    mkdir -p $share/prisma
    cp dist/app.js $share/
    cp dist/prisma/seed.js prisma/schema.prisma $share/prisma/
    cp -R prisma/migrations $share/prisma/

    # Migrations run with the CLI of nixpkgs, which always matches its engine.
    substitute prisma.config.ts $share/prisma.config.ts \
      --replace-fail 'import "dotenv/config";' "" \
      --replace-fail '"prisma/config"' '"${prisma_7}/lib/prisma/packages/config"'

    makeWrapper ${lib.getExe bun} $out/bin/ataccotheque-server \
      --add-flags "--no-install $share/app.js" \
      --set NODE_ENV production \
      --prefix PATH : ${
        lib.makeBinPath [
          gnutar
          gzip
          qpdf
        ]
      }

    makeWrapper ${lib.getExe bun} $out/bin/ataccotheque-seed \
      --add-flags "--no-install $share/prisma/seed.js" \
      --set NODE_ENV production

    makeWrapper ${lib.getExe prisma_7} $out/bin/ataccotheque-migrate \
      --add-flags "migrate deploy" \
      --chdir $share \
      --set CHECKPOINT_DISABLE 1 \
      --prefix PATH : ${lib.makeBinPath [ openssl ]}

    runHook postInstall
  '';

  meta = {
    description = "API of ATACCothèque, also able to serve its web interface";
    homepage = "https://github.com/Association-ATACC/ATACCotheque";
    license = lib.licenses.isc;
    mainProgram = "ataccotheque-server";
    platforms = lib.platforms.linux;
  };
})
