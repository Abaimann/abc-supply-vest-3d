/**
 * Daftar 8 vest produksi nyata ABC Supply (tampak depan + tampak belakang).
 */

export const CATALOG_PRODUCTS = [
  {
    id: 'vest-kkn-aksara',
    name: 'Vest KKN Kolaborasi Aksara',
    image: './catalog/real/kkn_aksara_front.jpg',
    hoverImage: './catalog/real/kkn_aksara_back.jpg',
    gallery: [
      { src: './catalog/real/kkn_aksara_front.jpg', label: 'Tampak depan' },
      { src: './catalog/real/kkn_aksara_back.jpg', label: 'Tampak belakang' },
    ],
    summary:
      'Vest navy 4 saku cargo dengan furing jaring dalam, 4 D-ring metal, bordir nama dada, serta logo KKN Kolaborasi Aksara di punggung.',
    specs: [
      ['Kain luar', 'Ripstop navy'],
      ['Furing dalam', 'Jaring (mesh) hitam'],
      ['Detail depan', '4 saku cargo, 4 D-ring metal, bordir nama & emblem bulat'],
      ['Detail belakang', 'Bordir 2 logo instansi + tulisan KKN Kolaborasi 2026 Aksara'],
    ],
    has3dMockup: true,
  },
  {
    id: 'vest-kkn-satyagama',
    name: 'Vest KKN Satyagama Bhumi Two-Tone',
    image: './catalog/real/satyagama_front.jpg',
    hoverImage: './catalog/real/satyagama_back.jpg',
    gallery: [
      { src: './catalog/real/satyagama_front.jpg', label: 'Tampak depan' },
      { src: './catalog/real/satyagama_back.jpg', label: 'Tampak belakang' },
    ],
    summary:
      'Vest dua warna hijau army dan krem khaki dengan furing jaring, 4 saku lipit, serta bordir Satyagama Bhumi Posko 71 UIN Walisongo.',
    specs: [
      ['Kombinasi warna', 'Hijau army tua & krem khaki'],
      ['Furing dalam', 'Jaring (mesh) breathable'],
      ['Detail depan', 'Papan nama bordir, logo KKN, dan 4 saku cargo lipit'],
      ['Detail belakang', 'Bordir merah marun Satyagama Bhumi KKN MIT-2026'],
    ],
    has3dMockup: true,
  },
  {
    id: 'vest-crew-warkop-djayate',
    name: 'Vest Crew Warkop Djayate',
    image: './catalog/real/djayate_front.jpg',
    hoverImage: './catalog/real/djayate_back.jpg',
    gallery: [
      { src: './catalog/real/djayate_front.jpg', label: 'Tampak depan' },
      { src: './catalog/real/djayate_back.jpg', label: 'Tampak belakang' },
    ],
    summary:
      'Vest seragam crew warna hitam elegan dengan skoder bahu, saku resleting pinggang, bordir CREW emas di dada, dan tipografi Warkop Djayate.',
    specs: [
      ['Warna kain', 'Hitam'],
      ['Detail depan', 'Bordir benang emas CREW, 4 saku cargo & 2 saku resleting'],
      ['Detail belakang', 'Bordir benang emas Warkop Djayate'],
    ],
    has3dMockup: true,
  },
  {
    id: 'vest-sppg-bgn',
    name: 'Vest Dapur SPPG Badan Gizi Nasional',
    image: './catalog/real/sppg_front.jpg',
    hoverImage: './catalog/real/sppg_back.jpg',
    gallery: [
      { src: './catalog/real/sppg_front.jpg', label: 'Tampak depan' },
      { src: './catalog/real/sppg_back.jpg', label: 'Tampak belakang' },
    ],
    summary:
      'Vest operasional biru navy dengan resleting senada, papan nama dada, emblem Badan Gizi Nasional, D-ring metal, dan bordir Dapur SPPG.',
    specs: [
      ['Warna kain', 'Navy blue + furing jaring'],
      ['Detail depan', 'Papan nama hitam, logo Badan Gizi Nasional, 4 saku flap & D-ring'],
      ['Detail belakang', 'Bordir putih Badan Gizi Nasional Dapur SPPG Yayasan GCHB & GCPB'],
    ],
    has3dMockup: true,
  },
  {
    id: 'vest-kader-adiwiyata',
    name: 'Vest Kader Adiwiyata Spendaroe',
    image: './catalog/real/adiwiyata_front.jpg',
    hoverImage: './catalog/real/adiwiyata_back.jpg',
    gallery: [
      { src: './catalog/real/adiwiyata_front.jpg', label: 'Tampak depan' },
      { src: './catalog/real/adiwiyata_back.jpg', label: 'Tampak belakang' },
    ],
    summary:
      'Vest hijau army dengan skoder bahu, resleting senada, saku resleting pinggang, emblem Adiwiyata Sidoarjo, dan bordir punggung tegas.',
    specs: [
      ['Warna kain', 'Hijau army tua'],
      ['Detail depan', 'Skoder bahu, 4 saku cargo + 2 saku resleting, emblem Adiwiyata & Sidoarjo'],
      ['Detail belakang', 'Bordir putih Kader Adiwiyata Spendaroe'],
    ],
    has3dMockup: true,
  },
  {
    id: 'vest-paku-bumi',
    name: 'Vest Proyek Paku Bumi Khaki',
    image: './catalog/real/pakubumi_front.jpg',
    hoverImage: './catalog/real/pakubumi_back.jpg',
    gallery: [
      { src: './catalog/real/pakubumi_front.jpg', label: 'Tampak depan' },
      { src: './catalog/real/pakubumi_back.jpg', label: 'Tampak belakang' },
    ],
    summary:
      'Vest lapangan warna khaki dengan skoder bahu, resleting penuh, saku resleting tengah, dan bordir logo Paku Bumi berwarna navy.',
    specs: [
      ['Warna kain', 'Khaki'],
      ['Detail depan', 'Skoder bahu, 4 saku flap cargo & 2 saku resleting praktis'],
      ['Detail belakang', 'Bordir navy logo & slogan Paku Bumi'],
    ],
    has3dMockup: true,
  },
  {
    id: 'vest-ners-unjani',
    name: 'Vest Ners Univ. Jenderal Achmad Yani',
    image: './catalog/real/unjani_front.jpg',
    hoverImage: './catalog/real/unjani_back.jpg',
    gallery: [
      { src: './catalog/real/unjani_front.jpg', label: 'Tampak depan' },
      { src: './catalog/real/unjani_back.jpg', label: 'Tampak belakang' },
    ],
    summary:
      'Vest hitam profesi keperawatan dengan 4 saku cargo, D-ring metal, bordir nama & lambang PPNI, serta grafis detak jantung Ners di punggung.',
    specs: [
      ['Warna kain', 'Hitam pekat'],
      ['Detail depan', 'Bordir nama profesi, logo keperawatan, 4 saku cargo & D-ring'],
      ['Detail belakang', 'Bordir Ners grafik EKG Universitas Jenderal Achmad Yani'],
    ],
    has3dMockup: true,
  },
  {
    id: 'vest-kpm-uin-ponorogo',
    name: 'Vest KPM 2026 UIN Ponorogo',
    image: './catalog/real/uin_ponorogo_front.jpg',
    hoverImage: './catalog/real/uin_ponorogo_back.jpg',
    gallery: [
      { src: './catalog/real/uin_ponorogo_front.jpg', label: 'Tampak depan' },
      { src: './catalog/real/uin_ponorogo_back.jpg', label: 'Tampak belakang' },
    ],
    summary:
      'Vest navy potongan lapangan dengan 4 saku cargo, D-ring metal pinggang, nama dada, serta bordir punggung KPM 2026 UINPO.',
    specs: [
      ['Warna kain', 'Navy blue'],
      ['Detail depan', 'Bordir nama langsung, emblem kampus, 4 saku cargo & D-ring'],
      ['Detail belakang', 'Bordir putih KPM 2026 UINPO Universitas Kiai Ageng Muhammad Besari'],
    ],
    has3dMockup: true,
  },
];
