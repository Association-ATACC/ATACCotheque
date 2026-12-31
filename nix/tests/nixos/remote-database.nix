# Database on another machine with a password, custom directories, no nginx.
{
  name = "ataccotheque-remote-database";

  nodes = {
    database =
      { pkgs, ... }:
      {
        networking.firewall.allowedTCPPorts = [ 5432 ];

        services.postgresql = {
          enable = true;
          enableTCPIP = true;
          authentication = "host exams exams all scram-sha-256";
          initialScript = pkgs.writeText "init.sql" ''
            CREATE ROLE exams LOGIN PASSWORD 'p@ss/word';
            CREATE DATABASE exams OWNER exams;
          '';
        };
      };

    server =
      { config, ... }:
      {
        virtualisation.memorySize = 2048;

        environment.etc = {
          "secrets/database-url".text = "postgresql://exams:p%40ss%2Fword@database:5432/exams";
          "secrets/jwt".text = "not-a-secret";
          "secrets/meilisearch".text = "not-a-secret-master-key";
        };

        services.ataccotheque = {
          enable = true;
          domain = "localhost";
          port = 8099;
          filesDir = "/srv/exams/files";
          exportDir = "/srv/exams/export";
          jwtSecretFile = "/etc/secrets/jwt";
          meilisearch.masterKeyFile = "/etc/secrets/meilisearch";
          database = {
            createLocally = false;
            urlFile = "/etc/secrets/database-url";
          };
        };

        assertions = [
          {
            assertion = !config.services.postgresql.enable && !config.services.nginx.enable;
            message = "PostgreSQL and nginx must not be enabled on the server.";
          }
        ];
      };
  };

  testScript = ''
    database.wait_for_unit("postgresql.target")
    database.wait_for_open_port(5432)
    server.wait_for_unit("ataccotheque.service")
    server.wait_for_open_port(8099)

    server.succeed("ataccotheque-e2e http://localhost:8099")
    server.succeed("test -n \"$(ls /srv/exams/files)\"")
    server.succeed("test -n \"$(ls /srv/exams/export)\"")
    server.fail("grep --recursive --quiet 'p%40ss' /etc/systemd/system/ataccotheque.service")
  '';
}
