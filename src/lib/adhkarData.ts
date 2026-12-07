export type AdhkarCategory = 'morning' | 'evening' | 'after_prayer' | 'sleep';

export interface AdhkarEntry {
  id: string;
  category: AdhkarCategory;
  titleEn: string;
  titleSo: string;
  arabic: string;
  transliteration: string;
  translationEn: string;
  translationSo: string;
  repeat: number;
  referenceEn: string;
  referenceSo: string;
}

export const ADHKAR_CATEGORIES: Array<{
  id: AdhkarCategory;
  labelEn: string;
  labelSo: string;
}> = [
  { id: 'morning', labelEn: 'Morning Adhkar', labelSo: 'Adkaarta Subaxda' },
  { id: 'evening', labelEn: 'Evening Adhkar', labelSo: 'Adkaarta Galabta' },
  { id: 'after_prayer', labelEn: 'After Prayer', labelSo: 'Salaadda Kadib' },
  { id: 'sleep', labelEn: 'Before Sleep & Daily', labelSo: 'Hurdada & Maalinlaha' },
];

export const ADHKAR_ENTRIES: AdhkarEntry[] = [
  // MORNING ADHKAR
  {
    id: 'm_kursi',
    category: 'morning',
    titleEn: 'Ayat al-Kursi',
    titleSo: 'Aayadda Kursiga',
    arabic:
      'ٱللَّهُ لَا إِلَـٰهَ إِلَّا هُوَ ٱلْحَىُّ ٱلْقَيُّومُ ۚ لَا تَأْخُذُهُۥ سِنَةٌ وَلَا نَوْمٌ ۚ لَّهُۥ مَا فِى ٱلسَّمَـٰوَٰتِ وَمَا فِى ٱلْأَرْضِ ۗ مَن ذَا ٱلَّذِى يَشْفَعُ عِندَهُۥٓ إِلَّا بِإِذْنِهِۦ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَىْءٍ مِّنْ عِلْمِهِۦٓ إِلَّا بِمَا شَآءَ ۚ وَسِعَ كُرْسِيُّهُ ٱلسَّمَـٰوَٰتِ وَٱلْأَرْضَ ۖ وَلَا يَـُٔودُهُۥ حِفْظُهُمَا ۚ وَهُوَ ٱلْعَلِىُّ ٱلْعَظِيمُ',
    transliteration:
      'Allahu la ilaha illa Huwal-Hayyul-Qayyum. La ta’khudhuhu sinatun wa la nawm...',
    translationEn:
      'Allah — there is no deity except Him, the Ever-Living, the Sustainer of all existence. Protection throughout the day until evening.',
    translationSo:
      'Eebe ma jiro ilaah xaq lagu caabudo isaga mooyee, waa kan nool ee abid taagan. Qofkii subaxdii akhriya waxaa laga ilaaliyaa shaydaanka ilaa galabta.',
    repeat: 1,
    referenceEn: 'Al-Baqarah 2:255',
    referenceSo: 'Al-Baqara 2:255',
  },
  {
    id: 'm_quls',
    category: 'morning',
    titleEn: 'Al-Ikhlas, Al-Falaq & An-Nas',
    titleSo: 'Qul Huwallahu & Labada Qul A’uudhu',
    arabic:
      'قُلْ هُوَ ٱللَّهُ أَحَدٌ ۝ قُلْ أَعُوذُ بِرَبِّ ٱلْفَلَقِ ۝ قُلْ أَعُوذُ بِرَبِّ ٱلنَّاسِ',
    transliteration:
      'Qul Huwallahu Ahad · Qul a’udhu bi-Rabbil-falaq · Qul a’udhu bi-Rabbin-nas',
    translationEn:
      'Recite Surah Al-Ikhlas, Al-Falaq, and An-Nas three times each morning for complete protection.',
    translationSo:
      'Akhri Suuradaha Al-Ikhlaas, Al-Falaq iyo An-Naas min saddex jeer subaxdii si Eebe kuugu xafido wax walba.',
    repeat: 3,
    referenceEn: 'Surahs 112–114 (3x)',
    referenceSo: 'Suuradaha 112–114 (3x)',
  },
  {
    id: 'm_sayyid',
    category: 'morning',
    titleEn: 'Sayyid al-Istighfar',
    titleSo: 'Sayidul Istighfaar (Dambi-dhaafka Weyn)',
    arabic:
      'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ',
    transliteration:
      'Allahumma Anta Rabbi la ilaha illa Anta, khalaqtani wa ana ‘abduka, wa ana ‘ala ‘ahdika wa wa’dika mastata’tu...',
    translationEn:
      'O Allah, You are my Lord, none has the right to be worshipped except You. You created me and I am Your servant... Forgive me.',
    translationSo:
      'Ilaahayow Adiga ayaa ah Rabbigayga, ilaah kale ma jiro Adiga mooyee. Adigaa i abuuray aniguna addoonkaaga ayaan ahay... ii dambi dhaaf.',
    repeat: 1,
    referenceEn: 'Sahih al-Bukhari',
    referenceSo: 'Saxiixul Bukhaari',
  },
  {
    id: 'm_asbahna',
    category: 'morning',
    titleEn: 'Entering the Morning in Praise',
    titleSo: 'Waa Waaberiisanay iyadoo Mulkigu Eebe leeyahay',
    arabic:
      'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
    transliteration:
      'Asbahna wa asbahal-mulku lillah, walhamdulillahi, la ilaha illallahu wahdahu la sharika lah, lahul-mulku wa lahul-hamdu wa Huwa ‘ala kulli shay’in Qadir.',
    translationEn:
      'We have reached the morning and the dominion belongs to Allah; all praise is for Allah, Who has power over all things.',
    translationSo:
      'Waxaan waaberiisanay iyadoo mulkiga oo dhan uu leeyahay Eebe, mahadna Eebe ayaa iska leh, wax walbana waa uu karaa.',
    repeat: 1,
    referenceEn: 'Sahih Muslim',
    referenceSo: 'Saxiixu Muslim',
  },
  {
    id: 'm_bismillah',
    category: 'morning',
    titleEn: 'Protection with the Name of Allah',
    titleSo: 'Magaca Eebe Waxba Dhibi Maayaan',
    arabic:
      'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ',
    transliteration:
      'Bismillahilladhi la yadurru ma‘asmihi shay’un fil-ardi wa la fis-sama’i wa Huwas-Sami‘ul-‘Alim.',
    translationEn:
      'In the Name of Allah, with Whose Name nothing on earth or in heaven can cause harm, and He is the All-Hearing, All-Knowing.',
    translationSo:
      'Magaca Eebe ee aanay waxba dhibin dhulka iyo samada isagoo magaciisu jiro, waana Maqle wax walba og.',
    repeat: 3,
    referenceEn: 'Abu Dawud & At-Tirmidhi (3x)',
    referenceSo: 'Abuu Daa’uud & Tirmidi (3x)',
  },
  {
    id: 'm_raditu',
    category: 'morning',
    titleEn: 'Contentment with Allah, Islam & Muhammad ﷺ',
    titleSo: 'Raalli Ku Noqoshada Eebe, Islaamka & Nabiga ﷺ',
    arabic:
      'رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا',
    transliteration:
      'Raditu billahi Rabban, wa bil-Islami dinan, wa bi-Muhammadin (ﷺ) nabiyyan.',
    translationEn:
      'I am pleased with Allah as my Lord, with Islam as my religion, and with Muhammad ﷺ as my Prophet.',
    translationSo:
      'Waxaan ku raalli noqday Eebe inuu yahay Rabbigay, Islaamkana diin, Nabi Muxammadna ﷺ nabi.',
    repeat: 3,
    referenceEn: 'Ahmad & Abu Dawud (3x)',
    referenceSo: 'Axmed & Abuu Daa’uud (3x)',
  },
  {
    id: 'm_hasbi',
    category: 'morning',
    titleEn: 'Sufficiency in Allah',
    titleSo: 'Eebe Ayaa Iigu Filan (Xasbiyallaahu)',
    arabic:
      'حَسْبِيَ اللَّهُ لَا إِلَهَ إِلَّا هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ',
    transliteration:
      'Hasbiyallahu la ilaha illa Huwa, ‘alayhi tawakkaltu wa Huwa Rabbul-‘Arshil-‘Azim.',
    translationEn:
      'Allah is sufficient for me; there is none worthy of worship but Him. Upon Him I rely, and He is the Lord of the Mighty Throne.',
    translationSo:
      'Eebe ayaa iigu filan, ilaah kale ma jiro isaga mooyee, isaga ayaan talo saartay, waana Rabbiga Carshiga weyn.',
    repeat: 7,
    referenceEn: 'Abu Dawud (7x)',
    referenceSo: 'Abuu Daa’uud (7x)',
  },
  {
    id: 'm_subhanallah',
    category: 'morning',
    titleEn: 'Tasbih & Praise 100 Times',
    titleSo: 'Subxaanallaahi wa bixamdihi (100 Jeer)',
    arabic: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
    transliteration: 'SubhanAllahi wa bihamdihi.',
    translationEn:
      'Glory and praise be to Allah. Whoever says this 100 times morning and evening earns unmatched reward.',
    translationSo:
      'Eebe waa ka hufan yahay nusqaan oo dhan mahadna isagaa leh. Qofkii yidhaahda 100 jeer subaxdii dambigiisa waa la dhaafaa.',
    repeat: 100,
    referenceEn: 'Sahih Muslim (100x)',
    referenceSo: 'Saxiixu Muslim (100x)',
  },

  // EVENING ADHKAR
  {
    id: 'e_kursi',
    category: 'evening',
    titleEn: 'Ayat al-Kursi (Evening Shield)',
    titleSo: 'Aayadda Kursiga (Ilaalinta Habeenka)',
    arabic:
      'ٱللَّهُ لَا إِلَـٰهَ إِلَّا هُوَ ٱلْحَىُّ ٱلْقَيُّومُ ۚ لَا تَأْخُذُهُۥ سِنَةٌ وَلَا نَوْمٌ ۚ لَّهُۥ مَا فِى ٱلسَّمَـٰوَٰتِ وَمَا فِى ٱلْأَرْضِ ۗ مَن ذَا ٱلَّذِى يَشْفَعُ عِندَهُۥٓ إِلَّا بِإِذْنِهِۦ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَىْءٍ مِّنْ عِلْمِهِۦٓ إِلَّا بِمَا شَآءَ ۚ وَسِعَ كُرْسِيُّهُ ٱلسَّمَـٰوَٰتِ وَٱلْأَرْضَ ۖ وَلَا يَـُٔودُهُۥ حِفْظُهُمَا ۚ وَهُوَ ٱلْعَلِىُّ ٱلْعَظِيمُ',
    transliteration:
      'Allahu la ilaha illa Huwal-Hayyul-Qayyum. La ta’khudhuhu sinatun wa la nawm...',
    translationEn:
      'Whoever recites Ayat al-Kursi in the evening will be protected until morning.',
    translationSo:
      'Qofkii galabtii akhriya Aayadda Kursiga waxaa Eebe ka ilaaliyaa shaydaanka ilaa waaberiga.',
    repeat: 1,
    referenceEn: 'Al-Baqarah 2:255',
    referenceSo: 'Al-Baqara 2:255',
  },
  {
    id: 'e_amsayna',
    category: 'evening',
    titleEn: 'Entering the Evening in Praise',
    titleSo: 'Waa Galabaysanay iyadoo Mulkigu Eebe leeyahay',
    arabic:
      'أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
    transliteration:
      'Amsayna wa amsal-mulku lillah, walhamdulillahi, la ilaha illallahu wahdahu la sharika lah, lahul-mulku wa lahul-hamdu wa Huwa ‘ala kulli shay’in Qadir.',
    translationEn:
      'We have reached the evening and dominion belongs to Allah; all praise is for Allah.',
    translationSo:
      'Waxaan galabaysanay iyadoo mulkiga oo dhan uu leeyahay Eebe, mahadna Eebe ayaa iska leh, wax walbana waa uu karaa.',
    repeat: 1,
    referenceEn: 'Sahih Muslim',
    referenceSo: 'Saxiixu Muslim',
  },
  {
    id: 'e_kalimat',
    category: 'evening',
    titleEn: 'Seeking Refuge in Allah’s Perfect Words',
    titleSo: 'Magangalka Erayada Eebe ee Dhammaystiran',
    arabic: 'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ',
    transliteration: 'A‘udhu bi-kalimatillahit-tammati min sharri ma khalaq.',
    translationEn:
      'I seek refuge in the perfect words of Allah from the evil of what He has created.',
    translationSo:
      'Waxaan ka magan galayaa erayada Eebe ee dhammaystiran sharka waxa uu abuuray.',
    repeat: 3,
    referenceEn: 'Sahih Muslim (3x)',
    referenceSo: 'Saxiixu Muslim (3x)',
  },
  {
    id: 'e_bismillah',
    category: 'evening',
    titleEn: 'Evening Protection with Allah’s Name',
    titleSo: 'Magaca Eebe Waxba Dhibi Maayaan',
    arabic:
      'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ',
    transliteration:
      'Bismillahilladhi la yadurru ma‘asmihi shay’un fil-ardi wa la fis-sama’i wa Huwas-Sami‘ul-‘Alim.',
    translationEn:
      'In the Name of Allah, with Whose Name nothing in earth or sky can cause harm.',
    translationSo:
      'Magaca Eebe ee aanay waxba dhibin dhulka iyo samada isagoo magaciisu jiro, waana Maqle wax walba og.',
    repeat: 3,
    referenceEn: 'Abu Dawud & At-Tirmidhi (3x)',
    referenceSo: 'Abuu Daa’uud & Tirmidi (3x)',
  },
  {
    id: 'e_bika_amsayna',
    category: 'evening',
    titleEn: 'By You We Enter Evening',
    titleSo: 'Ilaahow Adigaan Kugu Galabaysanay',
    arabic:
      'اللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ الْمَصِيرُ',
    transliteration:
      'Allahumma bika amsayna, wa bika asbahna, wa bika nahya, wa bika namutu, wa ilaykal-masir.',
    translationEn:
      'O Allah, by You we enter evening and morning, by You we live and die, and to You is the final return.',
    translationSo:
      'Ilaahow Adigaan kugu galabaysanay, Adigaana kugu waaberiisanay, Adigaan ku noolnahay kuna dhimanaa, xaggaaga ayaana loo soo noqonayaa.',
    repeat: 1,
    referenceEn: 'At-Tirmidhi',
    referenceSo: 'At-Tirmidi',
  },
  {
    id: 'e_quls',
    category: 'evening',
    titleEn: 'Al-Ikhlas, Al-Falaq & An-Nas (3x)',
    titleSo: 'Qul Huwallahu & Labada Qul A’uudhu',
    arabic:
      'قُلْ هُوَ ٱللَّهُ أَحَدٌ ۝ قُلْ أَعُوذُ بِرَبِّ ٱلْفَلَقِ ۝ قُلْ أَعُوذُ بِرَبِّ ٱلنَّاسِ',
    transliteration:
      'Qul Huwallahu Ahad · Qul a’udhu bi-Rabbil-falaq · Qul a’udhu bi-Rabbin-nas',
    translationEn:
      'Recite all three Surahs 3 times each evening for complete sufficiency and protection.',
    translationSo:
      'Akhri saddexdan Suuradood min 3 jeer galabtii waxay kaa filan yihiin wax walba.',
    repeat: 3,
    referenceEn: 'Surahs 112–114 (3x)',
    referenceSo: 'Suuradaha 112–114 (3x)',
  },

  // AFTER PRAYER ADHKAR
  {
    id: 'p_astaghfirullah',
    category: 'after_prayer',
    titleEn: 'Seeking Forgiveness After Salam',
    titleSo: 'Istighfaar & Allahumma Antas-Salaam',
    arabic:
      'أَسْتَغْفِرُ اللَّهَ (ثَلَاثًا) ۝ اللَّهُمَّ أَنْتَ السَّلَامُ وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ',
    transliteration:
      'Astaghfirullah (3x). Allahumma Antas-Salam wa minkas-salam, tabarakta ya Dhal-Jalali wal-Ikram.',
    translationEn:
      'I seek Allah’s forgiveness (3x). O Allah, You are Peace and from You comes peace; Blessed are You, O Owner of Majesty and Honor.',
    translationSo:
      'Eebe ayaan dambi-dhaaf weydiisanayaa (3x). Ilaahow Adigaa nabadgelyo ah, nabadgelyana xaggaaga ayay ka timaadaa.',
    repeat: 3,
    referenceEn: 'Sahih Muslim',
    referenceSo: 'Saxiixu Muslim',
  },
  {
    id: 'p_subhanallah',
    category: 'after_prayer',
    titleEn: 'SubhanAllah (33x)',
    titleSo: 'Subxaanallaah (33 Jeer)',
    arabic: 'سُبْحَانَ اللَّهِ',
    transliteration: 'SubhanAllah',
    translationEn: 'Glory be to Allah — say 33 times after each obligatory prayer.',
    translationSo: 'Eebe waa ka hufan yahay nusqaan oo dhan — salaad kasta kadib 33 jeer.',
    repeat: 33,
    referenceEn: 'Sahih Muslim (33x)',
    referenceSo: 'Saxiixu Muslim (33x)',
  },
  {
    id: 'p_alhamdulillah',
    category: 'after_prayer',
    titleEn: 'Alhamdulillah (33x)',
    titleSo: 'Alxamdulillaah (33 Jeer)',
    arabic: 'الْحَمْدُ لِلَّهِ',
    transliteration: 'Alhamdulillah',
    translationEn: 'All praise is due to Allah — say 33 times after each prayer.',
    translationSo: 'Mahad oo dhan Eebe ayaa iska leh — salaad kasta kadib 33 jeer.',
    repeat: 33,
    referenceEn: 'Sahih Muslim (33x)',
    referenceSo: 'Saxiixu Muslim (33x)',
  },
  {
    id: 'p_allahuakbar',
    category: 'after_prayer',
    titleEn: 'Allahu Akbar (33x)',
    titleSo: 'Allaahu Akbar (33 Jeer)',
    arabic: 'اللَّهُ أَكْبَرُ',
    transliteration: 'Allahu Akbar',
    translationEn: 'Allah is the Greatest — say 33 times after each prayer.',
    translationSo: 'Eebe ayaa ugu weyn — salaad kasta kadib 33 jeer.',
    repeat: 33,
    referenceEn: 'Sahih Muslim (33x)',
    referenceSo: 'Saxiixu Muslim (33x)',
  },
  {
    id: 'p_tahlil',
    category: 'after_prayer',
    titleEn: 'Completing the Hundredth Tasbih',
    titleSo: 'Dhammaystirka Boqolka (Laa Ilaaha Illallaah)',
    arabic:
      'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
    transliteration:
      'La ilaha illallahu wahdahu la sharika lah, lahul-mulku wa lahul-hamdu wa Huwa ‘ala kulli shay’in Qadir.',
    translationEn:
      'Completes 100 after 33x3 Tasbih; sins are forgiven even if like the foam of the sea.',
    translationSo:
      'Waxaa lagu dhammaystiraa 100-ka salaadda kadib, dambiyadana waa lagu dhaafaa.',
    repeat: 1,
    referenceEn: 'Sahih Muslim',
    referenceSo: 'Saxiixu Muslim',
  },

  // BEFORE SLEEP & DAILY
  {
    id: 's_bismika',
    category: 'sleep',
    titleEn: 'Dua Before Sleeping',
    titleSo: 'Ducada Hurdada',
    arabic: 'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا',
    transliteration: 'Bismika Allahumma amutu wa ahya.',
    translationEn: 'In Your Name, O Allah, I die (sleep) and I live (wake).',
    translationSo: 'Magacaaga Ilaahow ayaan ku seexdaa kuna soo toosaa.',
    repeat: 1,
    referenceEn: 'Sahih al-Bukhari',
    referenceSo: 'Saxiixul Bukhaari',
  },
  {
    id: 's_baqarah_end',
    category: 'sleep',
    titleEn: 'Last Two Verses of Al-Baqarah',
    titleSo: 'Labada Aayadood ee Ugu Dambaysa Al-Baqara',
    arabic:
      'آمَنَ الرَّسُولُ بِمَا أُنزِلَ إِلَيْهِ مِن رَّبِّهِ وَالْمُؤْمِنُونَ ۚ كُلٌّ آمَنَ بِاللَّهِ وَمَلَائِكَتِهِ وَكُتُبِهِ وَرُسُلِهِ...',
    transliteration:
      'Amanar-Rasulu bima unzila ilayhi mir-Rabbihi wal-mu’minun...',
    translationEn:
      'Whoever recites the last two verses of Surah Al-Baqarah at night, it will suffice him.',
    translationSo:
      'Qofkii habeenkii akhriya labada aayadood ee u dambaysa Suuradda Al-Baqara way ku filan yihiin.',
    repeat: 1,
    referenceEn: 'Al-Baqarah 2:285–286',
    referenceSo: 'Al-Baqara 2:285–286',
  },
  {
    id: 's_yunus',
    category: 'sleep',
    titleEn: 'Dua for Relief & Guidance',
    titleSo: 'Ducadii Nabi Yuunus (Farajka & Gargaarka)',
    arabic: 'لَا إِلَـٰهَ إِلَّا أَنتَ سُبْحَانَكَ إِنِّي كُنتُ مِنَ الظَّالِمِينَ',
    transliteration: 'La ilaha illa Anta Subhanaka inni kuntu minaz-zalimin.',
    translationEn:
      'There is no deity except You; exalted are You. Indeed, I have been of the wrongdoers.',
    translationSo:
      'Ilaah xaq lagu caabudo ma jiro Adiga mooyee, waa hufan tahay, aniguna waxaan ka mid noqday kuwii naftooda dulmiyay.',
    repeat: 3,
    referenceEn: 'Al-Anbiya 21:87',
    referenceSo: 'Al-Anbiyaa 21:87',
  },
  {
    id: 's_salawat',
    category: 'sleep',
    titleEn: 'Salawat Upon the Prophet ﷺ',
    titleSo: 'Salliga Nabiga ﷺ',
    arabic: 'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ',
    transliteration: 'Allahumma salli wa sallim ‘ala Nabiyyina Muhammad.',
    translationEn:
      'O Allah, send peace and blessings upon our Prophet Muhammad ﷺ.',
    translationSo: 'Ilaahow naxariis iyo nabadgelyo korkiisa yeel Nabigeenna Muxammad ﷺ.',
    repeat: 10,
    referenceEn: '10x Daily Sunnah',
    referenceSo: '10x Maalin kasta',
  },
];
