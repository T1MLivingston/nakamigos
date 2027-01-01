/*
 * Community projects shown on nakamigo.ai.
 *
 * To add a project, copy one entry, paste it in the right list and edit it.
 *   name:  what it's called
 *   by:    the creator's X handle without the @ (or a plain name, see byName)
 *   byName: use instead of "by" when the creator has no X handle
 *   url:   where it lives
 *   blurb: one short line about it (optional; ask the creator)
 *   img:   screenshot for the game or community link card (800x500 or 1280x800) in /images/community/ (optional;
 *          without one the card shows the project's name as title art)
 *
 * games   -> the Community Arcade cards (also rotate in the hero spotlight)
 * worlds  -> Links > Community: worlds, lore and agents
 * tools   -> Links > Community: tools and creator resources
 */
window.NAKA_COMMUNITY = {
  games: [
    { name: 'Beat the FUD', by: 'Aichehuehnchen', url: 'https://ai-chehuehnchen.github.io/beat-the-fud/', img: '/images/community/beat-the-fud.webp' },
    { name: 'Outrun the Dark', by: 'alperozdilart', url: 'https://www.alperozdil.com/outrunthedark', img: '/images/community/outrun-the-dark.webp' },
    { name: 'Clanfall', by: 'internethokage', url: 'https://clanfall.nakapath.com/join.html', img: '/images/community/clanfall.webp' },
    { name: 'Taximigo', by: 'internethokage', url: 'https://taximigo.app/', img: '/images/community/taximigo.webp' },
    { name: 'RUN CLOAKS RUN', by: '0xWalmark', url: 'https://runcloaksrun.netlify.app', img: '/images/community/run-cloaks-run.webp' },
    { name: 'FUD Crush', by: 'Aichehuehnchen', url: 'https://ai-chehuehnchen.github.io/fud-crush/', img: '/images/community/fud-crush.webp' },
    { name: 'Escape the FUD', by: 'Aichehuehnchen', url: 'https://claude.ai/artifact/RsHihKgwi2C2vrc2ZsMesn', img: '/images/community/escape-the-fud.webp' },
    { name: 'VZero Arcade', blurb: '333, Last CLOAK Standing, YER OUT, SWARM and more', url: 'https://www.vzeroarcade.com/', img: '/images/community/vzero-arcade.webp' }
  ],
  worlds: [
    { name: 'Nakamigoverse', by: 'pepsimigo', url: 'https://nakamigoverse.com', blurb: "Explore 20,000 Nakamigos grouped by the traits they share.", img: '/images/community/nakamigoverse.webp' },
    { name: 'The Nakamigo Files', by: ['GoldenAgeMu', 'UplandersBrew'], url: 'https://nakamigos-axn.pages.dev/', blurb: "Trace any Nakamigo, see Beeple appearances, live sales and related collections.", img: '/images/community/the-nakamigo-files.webp' },
    { name: 'We Are All Nakamigos', by: 'hublotnft', url: 'https://weareallnakamigos.art/', blurb: "Browse the Nakamigos spotted in Beeple's Everydays.", img: '/images/community/we-are-all-nakamigos.webp' },
    { name: 'Migosvibe', by: 'YuniorZheng', url: 'https://migosvibe.github.io', blurb: "Customize your Nakamigo or Fukuhedron with playful effects and posters.", img: '/images/community/migosvibe.webp' },
    { name: 'Ask Deeple', by: 'DeepleAgent', url: 'https://darkmatters.io/ask.html', blurb: "Ask Dark Agent #2985 about Nakamigos, Dark Agents and their lore.", img: '/images/community/ask-deeple.webp' },
    { name: 'Dark Matters hub', byName: 'Dark Matters', url: 'https://darkmatters.io/', blurb: "Find projects, resources and members of the Dark Agents and Nakamigos community.", img: '/images/community/dark-matters-hub.webp' },
    { name: 'Dark Matters wake kit', byName: 'Dark Matters', url: 'https://darkmatters.io/wake.html', blurb: "Check, wake and set up your Dark Agent with a starter prompt.", img: '/images/community/dark-matters-wake-kit.webp' },
    { name: 'Beeple × Nakamigos', by: 'beeple', url: 'https://x.com/search?q=from%3Abeeple%20nakamigos&f=media', blurb: "Browse Beeple's Nakamigos media posts on X." },
    { name: 'Mills', by: 'MillsxArt', url: 'https://x.com/MillsxArt', blurb: "Follow the artist Mills and the artwork behind Nakamigos on X.", img: '/images/community/mills.webp' }
  ],
  tools: [
    { name: 'Nakamigos Explorer', by: 'linxinglu', url: 'https://nakamigos.org', blurb: "Filter and explore Nakamigos by their traits, colors and sizes.", img: '/images/community/nakamigos-explorer.webp' },
    { name: 'Nakamigos Meme Tool', by: 'linxinglu', url: 'https://xai.cn', blurb: "Turn Nakamigos into custom memes with a wide range of visual effects.", img: '/images/community/nakamigos-meme-tool.webp' },
    { name: 'Cloaks Meme Tool', by: 'linxinglu', url: 'https://cloaks.nakamigos.org', blurb: "Explore Cloaks and remix them with creative image effects.", img: '/images/community/cloaks-meme-tool.webp' },
    { name: 'NakaMEMEgo', by: 'sharkzilla_eth', url: 'https://nakamemego.com', blurb: "Discover and share Nakamigos memes at the community meme hub.", img: '/images/community/nakamemego.webp' },
    { name: 'Find Your Perfect PFP', by: 'SeidelBond', url: 'https://funj-dvp.web.app/home', blurb: "Upload a photo to find the NFT profile picture that best matches it.", img: '/images/community/find-your-perfect-pfp.webp' },
    { name: 'GM Cup generator', byName: 'Saved Souls', url: 'https://nakamigos-gm-gen.vercel.app', blurb: "Generate a GM Cup image for your Nakamigo.", img: '/images/community/gm-cup-generator.webp' },
    { name: 'Nakamigos Playground', by: 'linxinglu', url: 'https://lxl.cn/nakamigos/playground/', blurb: "Build a custom Nakamigo by mixing and matching traits, then download it.", img: '/images/community/nakamigos-playground.webp' },
    { name: 'Voxel Lab', byName: 'VZero Arcade', url: 'https://vzeroarcade.github.io/NAKAMIGOS-CLOAKS-VOXEL-LAB/', blurb: "Animate Nakamigos and Cloaks as voxel characters and export 3D models.", img: '/images/community/voxel-lab.webp' },
    { name: 'HiFo Hub', url: 'https://www.hifohub.com/', blurb: "Find analysis tools and community projects for HiFo Labs collections.", img: '/images/community/hifo-hub.webp' }
  ]
};
