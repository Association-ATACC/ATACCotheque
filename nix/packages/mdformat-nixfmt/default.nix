# Formats the Nix code blocks of Markdown files.
{
  lib,
  buildPythonPackage,
  flit-core,
  mdformat,
  nixfmt,
}:

buildPythonPackage {
  pname = "mdformat-nixfmt";
  version = "1.0.0";
  pyproject = true;

  src = lib.fileset.toSource {
    root = ./.;
    fileset = lib.fileset.unions [
      ./mdformat_nixfmt.py
      ./pyproject.toml
    ];
  };

  postPatch = ''
    substituteInPlace mdformat_nixfmt.py \
      --replace-fail 'NIXFMT = "nixfmt"' 'NIXFMT = "${lib.getExe nixfmt}"'
  '';

  build-system = [ flit-core ];

  dependencies = [ mdformat ];

  pythonImportsCheck = [ "mdformat_nixfmt" ];

  meta.description = "Mdformat plugin to format Nix code blocks with nixfmt";
}
