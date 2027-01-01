# Fails when "nix fmt" would change a file.
{
  runCommand,
  formatter,
  src,
}:

runCommand "ataccotheque-formatting"
  { nativeBuildInputs = [ formatter ]; }
  ''
    cp -r ${src} src
    chmod -R +w src
    cd src
    treefmt --ci
    touch $out
  ''
