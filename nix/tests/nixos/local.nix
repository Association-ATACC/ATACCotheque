# Everything on one machine, behind nginx.
{
  name = "ataccotheque-local";

  nodes.machine = {
    virtualisation.memorySize = 2048;

    environment.etc = {
      "secrets/jwt".text = "not-a-secret";
      "secrets/meilisearch".text = "not-a-secret-master-key";
    };

    services.ataccotheque = {
      enable = true;
      domain = "localhost";
      jwtSecretFile = "/etc/secrets/jwt";
      meilisearch.masterKeyFile = "/etc/secrets/meilisearch";
      nginx = { };
    };
  };

  testScript = ''
    machine.wait_for_unit("ataccotheque.service")
    machine.wait_for_unit("nginx.service")
    machine.wait_for_open_port(3000)

    with subtest("end-to-end scenario through nginx"):
        public_file = machine.succeed("ataccotheque-e2e http://localhost").strip()

    with subtest("data is private to the service"):
        machine.succeed("test -n \"$(ls /var/lib/ataccotheque/export)\"")
        machine.fail("runuser -u nobody -- ls /var/lib/ataccotheque")

    with subtest("data survives a reboot"):
        machine.shutdown()
        machine.wait_for_unit("ataccotheque.service")
        machine.wait_for_open_port(3000)
        machine.succeed(f"curl --fail --silent http://localhost{public_file} | grep --quiet --text %PDF")
  '';
}
