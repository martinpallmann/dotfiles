return {
  "obsidian-nvim/obsidian.nvim",
  version = "*",
  lazy = true,
  ft = "markdown",
  cmd = { "Obsidian" },
  opts = {
    legacy_commands = false,
    workspaces = {
      {
        name = "personal",
        path = "~/zettelkasten/personal",
      },
      {
        name = "work",
        path = "~/zettelkasten/work",
      },
      {
        name = "mandate",
        path = "~/zettelkasten/mandate",
      },
    },
    notes_subdir = "notes",
    new_notes_location = "notes_subdir",
    daily_notes = {
      folder = "dailies",
      date_format = "%Y-%m-%d",
    },
  },
}
