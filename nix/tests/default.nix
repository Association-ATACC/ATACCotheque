{ self, pkgs }:
let
  packages = self.packages.${pkgs.stdenv.hostPlatform.system};

  e2e = pkgs.writeShellApplication {
    name = "ataccotheque-e2e";
    runtimeInputs = [
      pkgs.coreutils
      pkgs.curl
      pkgs.gnugrep
      pkgs.jq
      pkgs.oath-toolkit
    ];
    text = builtins.readFile ./e2e.sh;
  };

  nixosTest =
    module:
    pkgs.testers.runNixOSTest {
      imports = [ module ];
      defaults = {
        imports = [ self.nixosModules.default ];
        environment.systemPackages = [ e2e ];
      };
    };
in
{
  inherit (packages) backend frontend;

  formatting = pkgs.callPackage ./formatting.nix {
    formatter = self.formatter.${pkgs.stdenv.hostPlatform.system};
    src = self;
  };

  # Runs in the build sandbox, no virtual machine needed.
  package = pkgs.callPackage ./package.nix {
    inherit e2e;
    inherit (packages) backend frontend;
  };

  nixos-local = nixosTest ./nixos/local.nix;
  nixos-remote-database = nixosTest ./nixos/remote-database.nix;
}
