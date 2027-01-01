# Formats the shell code blocks of Markdown files. Not in nixpkgs.
{
  lib,
  buildPythonPackage,
  fetchPypi,
  mdformat,
  poetry-core,
  shfmt,
}:

buildPythonPackage rec {
  pname = "mdformat-shfmt";
  version = "0.2.0";
  pyproject = true;

  src = fetchPypi {
    pname = "mdformat_shfmt";
    inherit version;
    hash = "sha256-DA9mK08Ro/sdF1z2KTMLCAV6/pHNwlloK8joVvzfC3o=";
  };

  # The plugin has no option: use the same indentation as the .sh files.
  postPatch = ''
    substituteInPlace mdformat_shfmt/__init__.py \
      --replace-fail '["shfmt"]' '["${lib.getExe shfmt}", "--indent=2"]'
  '';

  build-system = [ poetry-core ];

  dependencies = [ mdformat ];

  pythonImportsCheck = [ "mdformat_shfmt" ];

  meta = {
    description = "Mdformat plugin to format shell code blocks";
    homepage = "https://github.com/hukkin/mdformat-shfmt";
    license = lib.licenses.mit;
  };
}
