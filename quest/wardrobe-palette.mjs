const colors = {
  holy:'212d48 688097 c9d8df eaf5f7 fffff2 f4bc4d 26d4d1',
  dragon:'191725 352843 4c425c 70617a ccc1bb e95346 ffaa39',
  frost:'143853 28619c 60c1e8 a4f2ff edffff d6ffff 7385ff',
  flame:'471d33 8f2d36 d94a35 ff8740 fff7a5 ffc34b 81f3dd',
  moon:'211735 342955 634497 9f72cf e6c7fc c1a7f7 eb6299',
  leaf:'172e32 245446 419061 8cc966 eff6ad d69a4f ffe381',
  star:'171739 2e3264 424993 796bb2 c8dfff f7bb55 60f2ff',
  beast:'512940 a95c78 f4a9b5 ffddce fff9eb fff1c3 5ce0c4',
  blood:'311329 701937 c62548 ff5155 ffd5ad e4ac55 ff3441',
  twin:'262647 464f7d 778ec5 b8e7fd ffffee eebd69 7fffdc',
  fudo:'281e38 70323c a64839 ea8a35 fff0a2 f5c044 3adae2',
  king:'4a2330 9c482d e6a33d ffda72 fff3b4 fff3cb 25d6b8',
  rage:'211427 492131 93233d d34a45 ffd59b e7c498 ff4528',
  phoenix:'4a1327 962639 ed4831 ff9c30 fff4a8 ffd34d 55f7f4',
  asura:'301a3e 632655 a32b67 ea5462 ffd498 ffac54 a68bff',
  gold:'422635 94562d e5a239 ffda61 fffbbf fff2b5 37c49e',
  wind:'13324a 176366 36b496 74ebad e0ffff f1da7e 87ffdf',
  ghost:'221b47 44367f 6952b2 b398f8 f8f6ff 94d9ff 6cffff'
};
export const WardrobePalette=Object.fromEntries(Object.entries(colors).map(([id,s])=>[id,s.split(' ').map(c=>'#'+c)]));
