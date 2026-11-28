const editions = [
  ['Core', 'RimWorld', 294100, 'ludeon.rimworld'],
  ['Royalty', 'Royalty', 1149640, 'ludeon.rimworld.royalty'],
  ['Ideology', 'Ideology', 1392840, 'ludeon.rimworld.ideology'],
  ['Biotech', 'Biotech', 1826140, 'ludeon.rimworld.biotech'],
  ['Anomaly', 'Anomaly', 2380740, 'ludeon.rimworld.anomaly'],
  ['Odyssey', 'Odyssey', 3022790, 'ludeon.rimworld.odyssey'],
];

export function groupMods(list = []) {
  const official = new Map();
  const mods = [];
  for (const mod of list) {
    const id = String(mod.ModID || '').toLowerCase();
    const edition = editions.find(([key, , app, packageId]) => [key.toLowerCase(), String(app), packageId].includes(id));
    if (edition) {
      const [key, name, app] = edition;
      if (!official.has(key)) official.set(key, { ...mod, key, name, app });
    } else mods.push(mod);
  }
  return { game: editions.flatMap(([key]) => official.has(key) ? [official.get(key)] : []), mods };
}
