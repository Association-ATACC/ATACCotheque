{
  deadnix,
  mdformat,
  nixfmt,
  prettier,
  shfmt,
  treefmt,
}:

treefmt.withConfig {
  runtimeInputs = [
    deadnix
    (mdformat.withPlugins (p: [
      p.mdformat-gfm
      (p.callPackage ./packages/mdformat-nixfmt { })
      (p.callPackage ./packages/mdformat-shfmt.nix { })
    ]))
    nixfmt
    prettier
    shfmt
  ];

  settings = {
    verbose = 1;
    on-unmatched = "info";
    tree-root-file = "flake.nix";

    excludes = [
      # Generated files
      "*.lock"
      "*/package-lock.json"
      "app/server/prisma/migrations/*"
    ];

    formatter = {
      prettier = {
        command = "prettier";
        options = [ "--write" ];
        includes = [
          "*.css"
          "*.html"
          "*.js"
          "*.json"
          "*.ts"
          "*.tsx"
          "*.yaml"
          "*.yml"
        ];
      };

      mdformat = {
        command = "mdformat";
        options = [
          "--wrap"
          "78"
          "--number"
        ];
        includes = [ "*.md" ];
      };

      shfmt = {
        command = "shfmt";
        options = [
          "--write"
          "--indent=2"
        ];
        includes = [ "*.sh" ];
      };

      deadnix = {
        command = "deadnix";
        options = [ "--edit" ];
        includes = [ "*.nix" ];
        priority = 1;
      };

      # After deadnix, which can leave code to format
      nixfmt = {
        command = "nixfmt";
        options = [
          "--width=70"
          "--strict"
        ];
        includes = [ "*.nix" ];
        priority = 2;
      };
    };
  };
}
