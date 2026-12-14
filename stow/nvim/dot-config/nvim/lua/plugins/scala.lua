-- Override LazyVim's lang.scala extra so nvim-metals uses the Homebrew-installed
-- `metals` (which ships its own JDK 25 default) instead of looking for a
-- binary in ~/.local/share/nvim/nvim-metals that was never installed.
return {
  {
    "scalameta/nvim-metals",
    opts = function(_, metals_config)
      metals_config.settings = metals_config.settings or {}
      metals_config.settings.useGlobalExecutable = true
      return metals_config
    end,
  },
}
