return {
  {
    "folke/which-key.nvim",
    optional = true,
    opts = {
      spec = {
        { "<leader>z", group = "zettelkasten" },
      },
    },
  },
  {
    "obsidian-nvim/obsidian.nvim",
    version = "*",
    lazy = true,
    ft = "markdown",
    cmd = { "Obsidian" },
    dependencies = {
      "nvim-lua/plenary.nvim",
    },
    opts = {
      workspaces = {
        {
          name = "zettelkasten",
          path = "~/zettelkasten",
        },
      },
      notes_subdir = "inbox",
      new_notes_location = "notes_subdir",
      daily_notes = {
        folder = "dailies",
        date_format = "%Y-%m-%d",
      },
      note_id_func = function(title)
        local suffix = ""
        if title ~= nil then
          suffix = title:gsub(" ", "-"):gsub("[^A-Za-z0-9-]", ""):lower()
        else
          for _ = 1, 4 do
            suffix = suffix .. string.char(math.random(65, 90))
          end
        end
        return tostring(os.time()) .. "-" .. suffix
      end,
      completion = {
        nvim_cmp = false,
        blink = true,
      },
      picker = {
        name = "snacks.pick",
      },
    },
    keys = {
      { "<leader>zn", "<cmd>Obsidian new<cr>", desc = "New Zettel" },
      { "<leader>zo", "<cmd>Obsidian quick_switch<cr>", desc = "Open Zettel" },
      { "<leader>zs", "<cmd>Obsidian search<cr>", desc = "Search Zettelkasten" },
      { "<leader>zb", "<cmd>Obsidian backlinks<cr>", desc = "Zettel Backlinks" },
      { "<leader>zt", "<cmd>Obsidian tags<cr>", desc = "Zettel Tags" },
      { "<leader>zd", "<cmd>Obsidian today<cr>", desc = "Daily Note" },
      { "<leader>zl", "<cmd>Obsidian links<cr>", desc = "Outgoing Links" },
      { "<leader>zr", "<cmd>Obsidian rename<cr>", desc = "Rename Zettel" },
    },
  },
}
