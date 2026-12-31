{
  lib,
  stdenvNoCC,
  fetchBunModules,
  nodejs,
}:
let
  root = ../../app/client;
in
stdenvNoCC.mkDerivation (finalAttrs: {
  pname = "ataccotheque-frontend";
  inherit (lib.importJSON (root + "/package.json")) version;

  src = lib.fileset.toSource {
    inherit root;
    fileset = lib.fileset.unions [
      (root + "/components.json")
      (root + "/index.html")
      (root + "/package.json")
      (root + "/public")
      (root + "/src")
      (root + "/tsconfig.app.json")
      (root + "/tsconfig.json")
      (root + "/tsconfig.node.json")
      (root + "/vite.config.ts")
    ];
  };

  nodeModules = fetchBunModules {
    inherit (finalAttrs) pname version;
    inherit root;
    hash = "sha256-phApgOF5JgbxqjZDJziyvTpNpaa0wh+rMSkftK+ea8k=";
  };

  nativeBuildInputs = [ nodejs ];

  configurePhase = ''
    runHook preConfigure

    cp -R $nodeModules node_modules
    chmod -R u+w node_modules

    runHook postConfigure
  '';

  # Same steps as the "build" script of package.json.
  buildPhase = ''
    runHook preBuild

    node node_modules/typescript/bin/tsc -b
    node node_modules/vite/bin/vite.js build

    runHook postBuild
  '';

  installPhase = ''
    runHook preInstall

    cp -R dist $out

    runHook postInstall
  '';

  meta = {
    description = "Web interface of ATACCothèque";
    homepage = "https://github.com/Association-ATACC/ATACCotheque";
    platforms = lib.platforms.linux;
  };
})
