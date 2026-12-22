"use strict";

// The released lake only reads the connected player's state. All rewards,
// equipment changes and inventory updates are settled by the town service.
window.lakeLink = (() => {
  const coats = ["茶トラ", "白猫", "黒猫", "サバトラ", "三毛猫", "ハチワレ"];
  const coat = () => lakeCloud.cat.coatId;
  const tiers = [{ rank: "R", hp: 6 }, { rank: "SR", hp: 12 }, { rank: "SSR", hp: 24 }, { rank: "LR", hp: 40 }];
  const tier = fish => tiers.find(item => item.rank === fish.healingRank);
  function describe(fish) {
    const gear = lakeProgress.gear.find(item => item.id === fish.gearId);
    const item = tier(fish);
    return [gear && gear.name + " 入手", fish.accessoryName && fish.accessoryName + " 入手",
      item && item.rank + " 回復魚　HP＋" + item.hp,
      fish.rareBaitGift && "幻魚の餌 ×" + fish.rareBaitGift,
      fish.dragonOffer && "海竜の気配…街に戻ると挑戦できます"].filter(Boolean).join("　");
  }
  return {
    trial: false, coats, coat, coatName: () => coats[coat()], catName: () => lakeCloud.cat.name,
    start: () => lakeCloud.read().quest,
    loadout: (quest, pair = quest.equipped) => lakeCloud.equipment.preview(quest, pair),
    maxHp: quest => lakeCloud.equipment.hpLimit(quest), tier, describe,
  };
})();
