{
  description = "ATACCothèque, a platform to store and browse past university exams";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.11";

  outputs =
    { self, nixpkgs }:
    let
      inherit (nixpkgs) lib;

      systems = [
        "x86_64-linux"
        "aarch64-linux"
      ];
      forAllSystems =
        f: lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      packages = forAllSystems (
        pkgs:
        let
          packages = import ./nix/packages { inherit pkgs; };
        in
        packages // { default = packages.backend; }
      );

      overlays.default = final: _prev: {
        ataccotheque-backend =
          self.packages.${final.stdenv.hostPlatform.system}.backend;
        ataccotheque-frontend =
          self.packages.${final.stdenv.hostPlatform.system}.frontend;
      };

      nixosModules = {
        default = self.nixosModules.ataccotheque;
        ataccotheque = lib.modules.importApply ./nix/modules/nixos.nix {
          inherit self;
        };
      };

      checks = forAllSystems (
        pkgs: import ./nix/tests { inherit self pkgs; }
      );

      devShells = forAllSystems (pkgs: {
        default = import ./nix/shell.nix { inherit pkgs; };
      });

      formatter = forAllSystems (
        pkgs: pkgs.callPackage ./nix/treefmt.nix { }
      );
    };
}
