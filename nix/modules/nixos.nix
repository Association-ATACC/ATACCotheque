{ self }:
{
  config,
  lib,
  modulesPath,
  pkgs,
  ...
}:
let
  inherit (lib)
    literalExpression
    mkDefault
    mkEnableOption
    mkIf
    mkMerge
    mkOption
    mkPackageOption
    types
    ;

  cfg = config.services.ataccotheque;

  flakePackages = self.packages.${pkgs.stdenv.hostPlatform.system};

  stateDirectories = [
    cfg.dataDir
    cfg.filesDir
    cfg.exportDir
  ];

  # Address the reverse proxy uses to reach the server.
  upstreamHost =
    if
      lib.elem cfg.host [
        "0.0.0.0"
        "::"
      ]
    then
      "127.0.0.1"
    else if lib.hasInfix ":" cfg.host then
      "[${cfg.host}]"
    else
      cfg.host;
in
{
  options.services.ataccotheque = {
    enable = mkEnableOption "ATACCothèque, a platform to store and browse past university exams";

    package = mkPackageOption flakePackages "backend" { pkgsText = "ataccotheque.packages.\${system}"; };

    frontendPackage = mkPackageOption flakePackages "frontend" {
      pkgsText = "ataccotheque.packages.\${system}";
    };

    domain = mkOption {
      type = types.str;
      example = "annales.example.org";
      description = ''
        Public domain name of the service.

        Passkeys are bound to this name: changing it invalidates the registered ones.
      '';
    };

    host = mkOption {
      type = types.str;
      default = "127.0.0.1";
      example = "0.0.0.0";
      description = "Address to listen on.";
    };

    port = mkOption {
      type = types.port;
      default = 3000;
      description = "Port to listen on.";
    };

    openFirewall = mkOption {
      type = types.bool;
      default = false;
      description = ''
        Whether to open {option}`services.ataccotheque.port` in the firewall.

        Browsers only send the session cookie over HTTPS, so logging in requires a
        reverse proxy. See {option}`services.ataccotheque.nginx`.
      '';
    };

    user = mkOption {
      type = types.str;
      default = "ataccotheque";
      description = "User account under which ATACCothèque runs.";
    };

    group = mkOption {
      type = types.str;
      default = "ataccotheque";
      description = "Group under which ATACCothèque runs.";
    };

    dataDir = mkOption {
      type = types.externalPath;
      default = "/var/lib/ataccotheque";
      description = "State directory of ATACCothèque.";
    };

    filesDir = mkOption {
      type = types.externalPath;
      default = "${cfg.dataDir}/files";
      defaultText = literalExpression ''"''${config.services.ataccotheque.dataDir}/files"'';
      example = "/srv/annales";
      description = "Directory where the past exams are stored.";
    };

    exportDir = mkOption {
      type = types.externalPath;
      default = "${cfg.dataDir}/export";
      defaultText = literalExpression ''"''${config.services.ataccotheque.dataDir}/export"'';
      example = "/srv/backup/annales";
      description = "Directory where the backups made from the web interface are stored.";
    };

    jwtSecretFile = mkOption {
      type = types.externalPath;
      example = "/run/secrets/ataccotheque-jwt";
      description = ''
        File containing the secret used to sign the sessions.
        It can be generated with `openssl rand -hex 32`.
      '';
    };

    database = {
      createLocally = mkOption {
        type = types.bool;
        default = true;
        description = ''
          Whether to create the PostgreSQL database and user locally.
          The connection uses the unix socket, without password.
        '';
      };

      name = mkOption {
        type = types.str;
        default = "ataccotheque";
        description = "Name of the local database.";
      };

      user = mkOption {
        type = types.str;
        default = "ataccotheque";
        description = "Owner of the local database.";
      };

      url = mkOption {
        type = types.nullOr (types.strMatching "postgres(ql)?://.*");
        default =
          if cfg.database.createLocally then
            "postgresql://${cfg.database.user}@localhost/${cfg.database.name}?host=/run/postgresql"
          else
            null;
        defaultText = literalExpression ''
          if config.services.ataccotheque.database.createLocally then
            "postgresql://''${user}@localhost/''${name}?host=/run/postgresql"
          else
            null
        '';
        example = "postgresql://ataccotheque@db.example.org:5432/ataccotheque";
        description = ''
          Connection URL of the database.

          This ends up in the world-readable Nix store. If the URL contains a
          password, use {option}`services.ataccotheque.database.urlFile` instead.
        '';
      };

      urlFile = mkOption {
        type = types.nullOr types.externalPath;
        default = null;
        example = "/run/secrets/ataccotheque-database-url";
        description = ''
          File containing the connection URL of the database, for example
          `postgresql://user:password@db.example.org:5432/ataccotheque`.
          Special characters in the password must be percent-encoded.
        '';
      };
    };

    meilisearch = {
      createLocally = mkOption {
        type = types.bool;
        default = true;
        description = "Whether to run Meilisearch locally.";
      };

      url = mkOption {
        type = types.str;
        default = "http://127.0.0.1:${toString config.services.meilisearch.listenPort}";
        defaultText = literalExpression ''"http://127.0.0.1:''${toString config.services.meilisearch.listenPort}"'';
        example = "https://search.example.org";
        description = "URL of the Meilisearch instance.";
      };

      masterKeyFile = mkOption {
        type = types.externalPath;
        example = "/run/secrets/meilisearch-master-key";
        description = ''
          File containing the master key of Meilisearch, at least 16 bytes long.
          It can be generated with `openssl rand -hex 32`.

          With a remote instance, any key that is allowed to manage and search
          the `exams` index is enough.
        '';
      };
    };

    nginx = mkOption {
      type = types.nullOr (
        types.submodule (
          import "${modulesPath}/services/web-servers/nginx/vhost-options.nix" { inherit config lib; }
        )
      );
      default = null;
      example = literalExpression ''
        {
          enableACME = true;
          forceSSL = true;
        }
      '';
      description = ''
        If not null, creates an nginx virtual host for
        {option}`services.ataccotheque.domain` with these settings.

        nginx is not required: it is only a convenient way to get HTTPS, and any
        other reverse proxy can forward all requests to the server.
      '';
    };

    settings = mkOption {
      type = types.submodule {
        freeformType = types.attrsOf types.str;

        options = {
          WEBAUTHN_RP_ID = mkOption {
            type = types.str;
            default = cfg.domain;
            defaultText = literalExpression "config.services.ataccotheque.domain";
            description = "Domain the passkeys are bound to.";
          };

          WEBAUTHN_ORIGIN = mkOption {
            type = types.str;
            default = "https://${cfg.domain}";
            defaultText = literalExpression ''"https://''${config.services.ataccotheque.domain}"'';
            description = "Origin from which the browsers access the service.";
          };

          TRUST_PROXY = mkOption {
            type = types.str;
            default = "loopback";
            example = "loopback, 10.0.0.2";
            description = ''
              Reverse proxies whose `X-Forwarded-For` header is trusted, see the
              [Express documentation](https://expressjs.com/en/guide/behind-proxies.html).
              Login attempts are limited per client address, so this must include
              your reverse proxy, and nothing more.
            '';
          };
        };
      };
      default = { };
      description = ''
        Environment variables of the server.

        They end up in the world-readable Nix store. Use
        {option}`services.ataccotheque.environmentFile` for secrets.
      '';
    };

    environmentFile = mkOption {
      type = types.nullOr types.externalPath;
      default = null;
      example = "/run/secrets/ataccotheque.env";
      description = "File with extra environment variables, in the format of {manpage}`systemd.exec(5)`.";
    };
  };

  config = mkIf cfg.enable {
    assertions = [
      {
        assertion = cfg.database.urlFile != null || cfg.database.url != null;
        message = "services.ataccotheque: set database.url or database.urlFile, or enable database.createLocally.";
      }
      {
        assertion = cfg.database.createLocally -> cfg.database.urlFile == null;
        message = "services.ataccotheque: database.urlFile requires database.createLocally = false.";
      }
      {
        assertion = cfg.database.createLocally -> cfg.database.user == cfg.user;
        message = "services.ataccotheque: with database.createLocally, database.user must be the same as user (peer authentication).";
      }
      {
        assertion = cfg.database.createLocally -> cfg.database.name == cfg.database.user;
        message = "services.ataccotheque: with database.createLocally, database.name must be the same as database.user (ensureDBOwnership).";
      }
    ];

    services.ataccotheque.settings = {
      API_PREFIX = "/api";
      CLIENT_DIR = "${cfg.frontendPackage}";
      EXPORT_DIR = cfg.exportDir;
      FILES_DIR = cfg.filesDir;
      HOST = cfg.host;
      MEILI_HOST = cfg.meilisearch.url;
      PORT = toString cfg.port;
    }
    // lib.optionalAttrs (cfg.database.urlFile == null && cfg.database.url != null) {
      DATABASE_URL = cfg.database.url;
    };

    services.postgresql = mkIf cfg.database.createLocally {
      enable = true;
      ensureDatabases = [ cfg.database.name ];
      ensureUsers = [
        {
          name = cfg.database.user;
          ensureDBOwnership = true;
        }
      ];
    };

    services.meilisearch = mkIf cfg.meilisearch.createLocally {
      enable = true;
      masterKeyFile = cfg.meilisearch.masterKeyFile;
      settings.env = mkDefault "production";
    };

    services.nginx = mkIf (cfg.nginx != null) {
      enable = true;
      virtualHosts.${cfg.domain} = mkMerge [
        cfg.nginx
        {
          locations =
            let
              proxyPass = "http://${upstreamHost}:${toString cfg.port}";
            in
            {
              "/" = {
                inherit proxyPass;
                recommendedProxySettings = mkDefault true;
                extraConfig = "client_max_body_size 250m;";
              };
              # Backups can be large: stream them instead of storing them twice.
              "= /api/export/upload" = {
                inherit proxyPass;
                recommendedProxySettings = mkDefault true;
                extraConfig = ''
                  client_max_body_size 25g;
                  proxy_request_buffering off;
                '';
              };
            };
        }
      ];
    };

    networking.firewall.allowedTCPPorts = mkIf cfg.openFirewall [ cfg.port ];

    systemd.tmpfiles.settings.ataccotheque = lib.genAttrs stateDirectories (_: {
      d = {
        inherit (cfg) user group;
        mode = "0750";
      };
    });

    systemd.services.ataccotheque = {
      description = "ATACCothèque";
      documentation = [ "https://github.com/Association-ATACC/ATACCotheque" ];
      wantedBy = [ "multi-user.target" ];
      wants = [ "network-online.target" ];
      requires = lib.optional cfg.database.createLocally "postgresql.target";
      after = [
        "network-online.target"
      ]
      ++ lib.optional cfg.database.createLocally "postgresql.target"
      ++ lib.optional cfg.meilisearch.createLocally "meilisearch.service";

      # systemd expands "%", which is common in database URLs.
      environment = lib.mapAttrs (_: lib.replaceStrings [ "%" ] [ "%%" ]) (
        {
          CORS_ORIGIN = cfg.settings.WEBAUTHN_ORIGIN;
          HOME = cfg.dataDir;
        }
        // cfg.settings
      );

      unitConfig.RequiresMountsFor = stateDirectories;

      script = ''
        read_credential() { cat "$CREDENTIALS_DIRECTORY/$1"; }

        JWT_SECRET=$(read_credential jwt_secret)
        MEILI_MASTER_KEY=$(read_credential meili_master_key)
        export JWT_SECRET MEILI_MASTER_KEY
      ''
      + lib.optionalString (cfg.database.urlFile != null) ''
        DATABASE_URL=$(read_credential database_url)
        export DATABASE_URL
      ''
      + ''

        ${lib.getExe' cfg.package "ataccotheque-migrate"}
        ${lib.getExe' cfg.package "ataccotheque-seed"}
        exec ${lib.getExe' cfg.package "ataccotheque-server"}
      '';

      serviceConfig = {
        User = cfg.user;
        Group = cfg.group;
        WorkingDirectory = cfg.dataDir;
        Restart = "on-failure";
        RestartSec = 5;

        EnvironmentFile = mkIf (cfg.environmentFile != null) cfg.environmentFile;
        LoadCredential = [
          "jwt_secret:${cfg.jwtSecretFile}"
          "meili_master_key:${cfg.meilisearch.masterKeyFile}"
        ]
        ++ lib.optional (cfg.database.urlFile != null) "database_url:${cfg.database.urlFile}";

        # Hardening
        CapabilityBoundingSet = "";
        LockPersonality = true;
        NoNewPrivileges = true;
        PrivateDevices = true;
        PrivateMounts = true;
        PrivateTmp = true;
        ProtectClock = true;
        ProtectControlGroups = true;
        ProtectHome = "tmpfs";
        ProtectHostname = true;
        ProtectKernelLogs = true;
        ProtectKernelModules = true;
        ProtectKernelTunables = true;
        ProtectSystem = "strict";
        ReadWritePaths = stateDirectories;
        RemoveIPC = true;
        RestrictAddressFamilies = [
          "AF_INET"
          "AF_INET6"
          "AF_UNIX"
        ];
        RestrictNamespaces = true;
        RestrictRealtime = true;
        RestrictSUIDSGID = true;
        SystemCallArchitectures = "native";
        UMask = "0077";
      };
    };

    users.users = mkIf (cfg.user == "ataccotheque") {
      ataccotheque = {
        inherit (cfg) group;
        isSystemUser = true;
      };
    };
    users.groups = mkIf (cfg.group == "ataccotheque") { ataccotheque = { }; };
  };
}
