{ pkgs }:
let
  fetchBunModules = pkgs.callPackage ./fetch-bun-modules.nix { };
in
{
  backend = pkgs.callPackage ./backend.nix { inherit fetchBunModules; };
  frontend = pkgs.callPackage ./frontend.nix {
    inherit fetchBunModules;
  };
}
