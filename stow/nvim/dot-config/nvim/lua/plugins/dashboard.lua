return {
  "folke/snacks.nvim",
  opts = function(_, opts)
    opts.dashboard = opts.dashboard or {}
    opts.dashboard.preset = opts.dashboard.preset or {}

    opts.dashboard.preset.header = [[
 ___  _________        ___       __   ________  ________  ___  __    ________      
|\  \|\___   ___\     |\  \     |\  \|\   __  \|\   __  \|\  \|\  \ |\   ____\     
\ \  \|___ \  \_|     \ \  \    \ \  \ \  \|\  \ \  \|\  \ \  \/  /|\ \  \___|_    
 \ \  \   \ \  \       \ \  \  __\ \  \ \  \\\  \ \   _  _\ \   ___  \ \_____  \   
  \ \  \   \ \  \       \ \  \|\__\_\  \ \  \\\  \ \  \\  \\ \  \\ \  \|____|\  \  
   \ \__\   \ \__\       \ \____________\ \_______\ \__\\ _\\ \__\\ \__\____\_\  \ 
    \|__|    \|__|        \|____________|\|_______|\|__|\|__|\|__| \|__|\_________\
                                                                       \|_________|
                                                                                   
                                                                     on my machine.
    ]]

    opts.dashboard.preset.keys = opts.dashboard.preset.keys or {}
    table.insert(opts.dashboard.preset.keys, 1, {
      icon = "󰎚 ",
      key = "t",
      desc = "Zettelkasten Today",
      action = ":Obsidian today",
    })
    table.insert(opts.dashboard.preset.keys, 2, {
      icon = " ",
      key = "Z",
      desc = "Zettelkasten Search",
      action = ":Obsidian search",
    })
    table.insert(opts.dashboard.preset.keys, 3, {
      icon = " ",
      key = "N",
      desc = "New Note",
      action = ":Obsidian new",
    })
    table.insert(opts.dashboard.preset.keys, 4, {
      icon = "󰉋 ",
      key = "w",
      desc = "Zettelkasten Workspace",
      action = ":Obsidian workspace",
    })

    opts.dashboard.sections = {
      { section = "header" },
      { section = "keys", gap = 1, padding = 1 },
      { section = "startup" },
    }
  end,
}
