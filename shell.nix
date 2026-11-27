with import <nixpkgs> { };

pkgs.mkShell {
  name = "irof";

  nativeBuildInputs = [ pkgs.bashInteractive ];

  buildInputs = with pkgs; [
    # runtime for 11ty, the HUML adapter and node:test
    nodejs
    # task runner
    just
    jq
    curl
  ];

  shellHook = ''
    echo "irof dev shell :: run 'just' to list tasks"
  '';
}
