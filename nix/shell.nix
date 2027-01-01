{ pkgs }:

pkgs.mkShell {
  packages = [
    pkgs.bun
    pkgs.meilisearch
    pkgs.nodejs
    pkgs.postgresql
    pkgs.prisma_7
    pkgs.qpdf
  ];

  # Lets "bunx prisma" work: the engine it downloads does not run on NixOS.
  env.PRISMA_SCHEMA_ENGINE_BINARY = pkgs.lib.getExe pkgs.prisma-engines_7;
}
