/* Wheel of Life — content library (bilingual).
   Domains, deep-assessment questions, suggested activities, motivational messages, badges. */
(function () {
  'use strict';

  // ---------- Domains ----------
  // key, icon, color, name, short label (for the wheel), description, 4 questions.
  const DOMAINS = [
    {
      key: 'health', icon: '💪', color: '#22c55e', core: true,
      name: { en: 'Health & Fitness', ar: 'الصحة واللياقة' },
      short: { en: 'Health', ar: 'الصحة' },
      desc: { en: 'Physical health, sleep, nutrition, energy', ar: 'الصحة البدنية، النوم، التغذية، الطاقة' },
      q: [
        { en: 'I sleep well and wake up rested.', ar: 'أنام جيدًا وأستيقظ وأنا أشعر بالراحة.' },
        { en: 'I am physically active on a regular basis.', ar: 'أمارس نشاطًا بدنيًا بانتظام.' },
        { en: 'I eat in a way that supports my health.', ar: 'أتناول طعامًا يدعم صحتي.' },
        { en: 'I look after my health (check-ups, not ignoring symptoms).', ar: 'أهتم بصحتي (الفحوصات الدورية وعدم إهمال الأعراض).' }
      ]
    },
    {
      key: 'mind', icon: '🧠', color: '#a855f7', core: true,
      name: { en: 'Mind & Emotions', ar: 'النفس والمشاعر' },
      short: { en: 'Mind', ar: 'النفس' },
      desc: { en: 'Stress, mood, emotional resilience', ar: 'التوتر، المزاج، المرونة النفسية' },
      q: [
        { en: 'I handle stress and pressure well.', ar: 'أتعامل مع التوتر والضغوط بشكل جيد.' },
        { en: 'My mood is generally positive and stable.', ar: 'مزاجي إيجابي ومستقر في الغالب.' },
        { en: 'I can express my feelings and ask for help when I need it.', ar: 'أستطيع التعبير عن مشاعري وطلب المساعدة عند الحاجة.' },
        { en: 'I talk to myself with kindness and confidence.', ar: 'أتحدث مع نفسي بلطف وثقة.' }
      ]
    },
    {
      key: 'career', icon: '💼', color: '#3b82f6', core: true,
      name: { en: 'Career & Work', ar: 'العمل والمسار المهني' },
      short: { en: 'Career', ar: 'العمل' },
      desc: { en: 'Job, study or main occupation', ar: 'الوظيفة أو الدراسة أو الانشغال الرئيسي' },
      q: [
        { en: 'I find my work satisfying and meaningful.', ar: 'أجد عملي مُرضيًا وذا معنى.' },
        { en: 'I am developing my skills and abilities.', ar: 'أطوّر مهاراتي وقدراتي.' },
        { en: 'I have a clear direction for where my work is heading.', ar: 'لديّ رؤية واضحة لمسار عملي.' },
        { en: 'My work leaves enough time and energy for the rest of my life.', ar: 'يترك لي عملي وقتًا وطاقة كافيين لبقية جوانب حياتي.' }
      ]
    },
    {
      key: 'finance', icon: '💰', color: '#eab308', core: true,
      name: { en: 'Finance', ar: 'المال' },
      short: { en: 'Finance', ar: 'المال' },
      desc: { en: 'Income, savings, debt, financial confidence', ar: 'الدخل، الادخار، الديون، الأمان المالي' },
      q: [
        { en: 'My income comfortably covers my needs.', ar: 'يغطي دخلي احتياجاتي بارتياح.' },
        { en: 'I save regularly and have an emergency fund.', ar: 'أدّخر بانتظام ولديّ مدخرات للطوارئ.' },
        { en: 'My debts are under control.', ar: 'ديوني تحت السيطرة.' },
        { en: 'I have a plan for my future financial goals.', ar: 'لديّ خطة لأهدافي المالية المستقبلية.' }
      ]
    },
    {
      key: 'family', icon: '👨‍👩‍👧', color: '#ef4444', core: true,
      name: { en: 'Family & Relationships', ar: 'الأسرة والعلاقات' },
      short: { en: 'Family', ar: 'الأسرة' },
      desc: { en: 'Spouse, children, parents, close family', ar: 'الزوج/الزوجة، الأبناء، الوالدان، الأقارب' },
      q: [
        { en: 'I spend quality time with my family.', ar: 'أقضي وقتًا نوعيًا مع أسرتي.' },
        { en: 'I feel understood and supported by those closest to me.', ar: 'أشعر بالتفهّم والدعم من أقرب الناس إليّ.' },
        { en: 'Disagreements in my family are handled respectfully.', ar: 'تُدار الخلافات في أسرتي باحترام.' },
        { en: "I contribute positively to my family's wellbeing.", ar: 'أساهم بشكل إيجابي في سعادة أسرتي.' }
      ]
    },
    {
      key: 'social', icon: '🤝', color: '#ec4899', core: true,
      name: { en: 'Social & Friends', ar: 'الأصدقاء والمجتمع' },
      short: { en: 'Social', ar: 'المجتمع' },
      desc: { en: 'Friendships, community, belonging', ar: 'الصداقات، المجتمع، الانتماء' },
      q: [
        { en: 'I have friends I can rely on.', ar: 'لديّ أصدقاء أستطيع الاعتماد عليهم.' },
        { en: 'I stay in regular contact with the people I care about.', ar: 'أتواصل بانتظام مع من يهمّني أمرهم.' },
        { en: 'I feel I belong to a community.', ar: 'أشعر بالانتماء إلى مجتمع.' },
        { en: 'I enjoy the social time I have.', ar: 'أستمتع بالوقت الذي أقضيه مع الآخرين.' }
      ]
    },
    {
      key: 'growth', icon: '📚', color: '#06b6d4', core: true,
      name: { en: 'Personal Growth & Learning', ar: 'التطوير الذاتي والتعلّم' },
      short: { en: 'Growth', ar: 'التطوير' },
      desc: { en: 'Reading, courses, self-development', ar: 'القراءة، الدورات، تطوير الذات' },
      q: [
        { en: 'I regularly learn something new.', ar: 'أتعلّم شيئًا جديدًا بانتظام.' },
        { en: 'I read or study things that enrich me.', ar: 'أقرأ أو أدرس ما يُثريني.' },
        { en: 'I am actively working toward personal goals.', ar: 'أعمل بجدية لتحقيق أهدافي الشخصية.' },
        { en: 'I step outside my comfort zone to grow.', ar: 'أخرج من منطقة راحتي لأنمو.' }
      ]
    },
    {
      key: 'fun', icon: '🎨', color: '#f97316', core: true,
      name: { en: 'Fun & Recreation', ar: 'الترفيه والهوايات' },
      short: { en: 'Fun', ar: 'الترفيه' },
      desc: { en: 'Hobbies, rest, travel, play', ar: 'الهوايات، الراحة، السفر، اللعب' },
      q: [
        { en: 'I make time for hobbies I enjoy.', ar: 'أخصص وقتًا لهوايات أستمتع بها.' },
        { en: 'I can rest without feeling guilty.', ar: 'أستطيع الراحة دون الشعور بالذنب.' },
        { en: 'I have new experiences (trips, outings, activities).', ar: 'أخوض تجارب جديدة (رحلات، نزهات، أنشطة).' },
        { en: 'I laugh and enjoy life often.', ar: 'أضحك وأستمتع بالحياة كثيرًا.' }
      ]
    },
    {
      key: 'spiritual', icon: '🕊️', color: '#14b8a6', core: true,
      name: { en: 'Spiritual', ar: 'الجانب الروحي' },
      short: { en: 'Spirit', ar: 'الروح' },
      desc: { en: 'Faith, purpose, values, inner peace', ar: 'الإيمان، المعنى، القيم، السكينة' },
      q: [
        { en: 'I keep a regular spiritual practice (prayer, reflection, remembrance).', ar: 'أحافظ على ممارسة روحية منتظمة (الصلاة، التأمل، الذكر).' },
        { en: 'I feel a clear sense of purpose and meaning.', ar: 'أشعر بوضوح الهدف والمعنى في حياتي.' },
        { en: 'I live in line with my values and beliefs.', ar: 'أعيش وفق قيمي ومبادئي.' },
        { en: 'I feel inner peace and gratitude.', ar: 'أشعر بالسكينة والامتنان.' }
      ]
    },
    // ---- Optional catalog ----
    {
      key: 'home', icon: '🏡', color: '#a16207', core: false,
      name: { en: 'Home & Environment', ar: 'المنزل والبيئة المحيطة' },
      short: { en: 'Home', ar: 'المنزل' },
      desc: { en: 'Home, workspace, organization, surroundings', ar: 'المنزل، مكان العمل، الترتيب، المحيط' },
      q: [
        { en: 'My home feels organized and comfortable.', ar: 'أشعر أن منزلي مرتّب ومريح.' },
        { en: 'My surroundings help me focus and relax.', ar: 'تساعدني البيئة من حولي على التركيز والاسترخاء.' },
        { en: 'I keep up with repairs and maintenance.', ar: 'أتابع أعمال الإصلاح والصيانة أولًا بأول.' },
        { en: 'I enjoy spending time at home.', ar: 'أستمتع بقضاء الوقت في المنزل.' }
      ]
    },
    {
      key: 'contribution', icon: '🌱', color: '#65a30d', core: false,
      name: { en: 'Contribution & Giving', ar: 'العطاء وخدمة المجتمع' },
      short: { en: 'Giving', ar: 'العطاء' },
      desc: { en: 'Volunteering, charity, helping others', ar: 'التطوع، الصدقة، مساعدة الآخرين' },
      q: [
        { en: 'I regularly help others.', ar: 'أساعد الآخرين بانتظام.' },
        { en: "I give to charity in a way I'm happy with.", ar: 'أتصدّق بقدر يرضيني.' },
        { en: 'I use my skills to benefit my community.', ar: 'أستخدم مهاراتي لنفع مجتمعي.' },
        { en: "I feel I'm making a positive difference.", ar: 'أشعر أنني أُحدث فرقًا إيجابيًا.' }
      ]
    },
    {
      key: 'marriage', icon: '❤️', color: '#f43f5e', core: false,
      name: { en: 'Marriage & Romance', ar: 'الزواج والعلاقة الزوجية' },
      short: { en: 'Marriage', ar: 'الزواج' },
      desc: { en: 'Your relationship with your spouse', ar: 'العلاقة مع شريك الحياة' },
      q: [
        { en: 'My spouse and I spend quality time together.', ar: 'نقضي أنا وشريك حياتي وقتًا نوعيًا معًا.' },
        { en: 'We communicate openly and respectfully.', ar: 'نتواصل بصراحة واحترام.' },
        { en: 'I feel loved and appreciated.', ar: 'أشعر بالحب والتقدير.' },
        { en: "We support each other's goals.", ar: 'ندعم أهداف بعضنا البعض.' }
      ]
    }
  ];

  // ---------- Suggested activities ----------
  // type: habit (perWeek) | milestone | numeric (target, unit, mode: monthly|total)
  // also: other domains this activity benefits (the "ripple effect").
  const H = (id, d, en, ar, perWeek, also) => ({ id, d, type: 'habit', en, ar, perWeek, also: also || [] });
  const M = (id, d, en, ar, also) => ({ id, d, type: 'milestone', en, ar, also: also || [] });
  const N = (id, d, en, ar, target, unit, mode, also) => ({ id, d, type: 'numeric', en, ar, target, unit, mode, also: also || [] });
  const U = (en, ar) => ({ en, ar });

  const ACTIVITIES = [
    // Health
    H('he1', 'health', 'Walk for 30 minutes', 'المشي لمدة 30 دقيقة', 4, ['mind']),
    H('he2', 'health', 'Sleep 7–8 hours', 'النوم من 7 إلى 8 ساعات', 5, ['mind']),
    H('he3', 'health', 'Drink 8 glasses of water', 'شرب 8 أكواب من الماء', 7),
    H('he4', 'health', 'Vegetables or fruit with every meal', 'الخضار أو الفاكهة مع كل وجبة', 5),
    H('he5', 'health', 'Strength or stretching exercises', 'تمارين القوة أو الإطالة', 2),
    H('he6', 'health', 'A day without sugary drinks', 'يوم بلا مشروبات سكرية', 5),
    M('he7', 'health', 'Get a full medical check-up', 'إجراء فحص طبي شامل'),
    N('he8', 'health', 'Lose weight', 'إنقاص الوزن', 5, U('kg', 'كجم'), 'total'),

    // Mind
    H('mi1', 'mind', '10 minutes of deep breathing or calm', '10 دقائق من التنفس العميق والهدوء', 5, ['spiritual']),
    H('mi2', 'mind', 'Write down 3 things I am grateful for', 'تدوين 3 أمور تبعث على الامتنان', 5, ['spiritual']),
    H('mi3', 'mind', 'A screen-free hour before sleep', 'ساعة بلا شاشات قبل النوم', 5, ['health']),
    H('mi4', 'mind', 'Journal my thoughts and feelings', 'تدوين أفكاري ومشاعري', 3),
    H('mi5', 'mind', 'Spend time outdoors in nature', 'قضاء وقت في الطبيعة', 2, ['fun']),
    M('mi6', 'mind', 'Talk to a counselor or trusted person about what worries me', 'التحدث مع مستشار أو شخص موثوق عمّا يقلقني'),
    M('mi7', 'mind', 'Identify my top 3 stress triggers and a plan for each', 'تحديد أكثر 3 مسببات للتوتر وخطة لكل منها'),

    // Career
    H('ca1', 'career', "Plan tomorrow's top 3 priorities", 'تحديد أهم 3 أولويات للغد', 5),
    H('ca2', 'career', '30 minutes of focused work without interruptions', '30 دقيقة من العمل المركّز دون مقاطعة', 5),
    H('ca3', 'career', 'Finish work on time', 'إنهاء العمل في وقته', 4, ['family']),
    M('ca4', 'career', 'Complete a professional course or certificate', 'إكمال دورة تدريبية أو شهادة مهنية', ['growth']),
    M('ca5', 'career', 'Update my CV', 'تحديث السيرة الذاتية'),
    M('ca6', 'career', 'Ask my manager or mentor for feedback', 'طلب ملاحظات من مديري أو مرشدي'),
    M('ca7', 'career', 'Set a clear one-year career goal', 'تحديد هدف مهني واضح لعام واحد'),
    N('ca8', 'career', 'Hours learning job skills', 'ساعات تعلّم مهارات العمل', 10, U('hours', 'ساعات'), 'monthly', ['growth']),

    // Finance
    N('fi1', 'finance', 'Save money every month', 'ادخار مبلغ كل شهر', 100, U('', ''), 'monthly'),
    H('fi2', 'finance', 'Record my daily expenses', 'تسجيل مصروفاتي اليومية', 6),
    H('fi3', 'finance', 'A no-spend day (essentials only)', 'يوم بلا مصروفات غير ضرورية', 2),
    M('fi4', 'finance', 'Create a monthly budget', 'إعداد ميزانية شهرية'),
    M('fi5', 'finance', 'Build an emergency fund (3 months of expenses)', 'تكوين صندوق طوارئ يغطي 3 أشهر'),
    M('fi6', 'finance', 'Review and cancel unused subscriptions', 'مراجعة الاشتراكات وإلغاء غير المستخدم منها'),
    N('fi7', 'finance', 'Pay off debt', 'سداد الديون', 1000, U('', ''), 'total'),

    // Family
    H('fa1', 'family', 'A family meal together', 'وجبة عائلية مشتركة', 4),
    H('fa2', 'family', 'Call or visit my parents', 'الاتصال بالوالدين أو زيارتهما', 3, ['spiritual']),
    H('fa3', 'family', 'Phone-free quality time with family', 'وقت نوعي مع الأسرة بلا هاتف', 3),
    H('fa4', 'family', 'Show appreciation to a family member', 'التعبير عن التقدير لأحد أفراد الأسرة', 5),
    H('fa5', 'family', 'Help with a household task', 'المساعدة في مهمة منزلية', 4),
    H('fa6', 'family', 'Weekly family gathering', 'جلسة عائلية أسبوعية', 1),
    M('fa7', 'family', 'Plan a family trip or outing', 'التخطيط لرحلة أو نزهة عائلية', ['fun']),

    // Social
    H('so1', 'social', 'Message or call a friend', 'مراسلة صديق أو الاتصال به', 3),
    H('so2', 'social', 'Meet friends in person', 'لقاء الأصدقاء وجهًا لوجه', 1, ['fun']),
    H('so3', 'social', 'Visit a relative or neighbor', 'زيارة قريب أو جار', 1, ['family']),
    M('so4', 'social', 'Reconnect with an old friend', 'إعادة التواصل مع صديق قديم'),
    M('so5', 'social', 'Join a club, group or community activity', 'الانضمام إلى نادٍ أو مجموعة أو نشاط مجتمعي', ['growth']),
    M('so6', 'social', 'Host a gathering', 'استضافة جمعة أو لقاء'),
    N('so7', 'social', 'New people I get to know', 'أشخاص جدد أتعرّف عليهم', 10, U('people', 'أشخاص'), 'total'),

    // Growth
    H('gr1', 'growth', 'Read 20 pages', 'قراءة 20 صفحة', 5),
    H('gr2', 'growth', 'Learn a new skill for 20 minutes', 'تعلّم مهارة جديدة لمدة 20 دقيقة', 3),
    H('gr3', 'growth', 'Practice a new language', 'ممارسة لغة جديدة', 4),
    H('gr4', 'growth', 'Weekly self-review', 'مراجعة ذاتية أسبوعية', 1, ['mind']),
    M('gr5', 'growth', 'Complete an online course', 'إكمال دورة عبر الإنترنت'),
    M('gr6', 'growth', 'Try something that scares me a little', 'تجربة شيء يخيفني قليلًا', ['mind']),
    N('gr7', 'growth', 'Books read', 'الكتب المقروءة', 12, U('books', 'كتب'), 'total'),

    // Fun
    H('fu1', 'fun', 'Time for my hobby', 'وقت لهوايتي', 2),
    H('fu2', 'fun', 'Guilt-free rest', 'وقت راحة بلا شعور بالذنب', 2, ['mind']),
    H('fu3', 'fun', 'Play a game or sport for fun', 'ممارسة لعبة أو رياضة للمتعة', 1, ['health']),
    H('fu4', 'fun', 'Watch or read something that makes me laugh', 'مشاهدة أو قراءة شيء يُضحكني', 2),
    M('fu5', 'fun', 'Plan a trip', 'التخطيط لرحلة'),
    M('fu6', 'fun', 'Learn a fun skill (cooking, drawing, photography…)', 'تعلّم مهارة ممتعة (طبخ، رسم، تصوير…)', ['growth']),
    N('fu7', 'fun', 'New experiences or places', 'تجارب أو أماكن جديدة', 2, U('experiences', 'تجارب'), 'monthly'),

    // Spiritual
    H('sp1', 'spiritual', 'Pray on time', 'المحافظة على الصلاة في وقتها', 7),
    H('sp2', 'spiritual', 'Daily Quran reading', 'ورد يومي من القرآن الكريم', 7),
    H('sp3', 'spiritual', 'Morning and evening remembrance (adhkar)', 'أذكار الصباح والمساء', 7, ['mind']),
    H('sp4', 'spiritual', '10 minutes of quiet reflection', '10 دقائق من التأمل والتفكّر', 3, ['mind']),
    H('sp5', 'spiritual', 'An act of kindness', 'عمل خير أو لطف', 3, ['social']),
    M('sp6', 'spiritual', 'Write down my personal values and purpose', 'كتابة قيمي الشخصية ورسالتي في الحياة', ['growth']),
    M('sp7', 'spiritual', 'Attend a beneficial lecture or study circle', 'حضور محاضرة أو درس نافع'),
    N('sp8', 'spiritual', 'Voluntary fasting days', 'أيام صيام التطوع', 2, U('days', 'أيام'), 'monthly', ['health']),

    // Home (optional)
    H('ho1', 'home', '10-minute tidy-up', 'ترتيب لمدة 10 دقائق', 5),
    H('ho2', 'home', 'Care for my plants', 'العناية بالنباتات', 3),
    M('ho3', 'home', 'Declutter one room', 'التخلص من الفوضى في غرفة واحدة'),
    M('ho4', 'home', 'Fix a postponed repair', 'إصلاح شيء مؤجّل في المنزل'),
    M('ho5', 'home', 'Create a cozy reading or work corner', 'تجهيز ركن مريح للقراءة أو العمل', ['growth']),

    // Contribution (optional)
    N('co1', 'contribution', 'Monthly charity', 'صدقة شهرية', 20, U('', ''), 'monthly', ['spiritual']),
    N('co2', 'contribution', 'Volunteering hours', 'ساعات التطوع', 4, U('hours', 'ساعات'), 'monthly', ['social']),
    H('co3', 'contribution', 'Help someone in need', 'مساعدة محتاج', 1, ['spiritual']),
    M('co4', 'contribution', 'Teach someone a skill I have', 'تعليم شخص مهارة أتقنها'),
    M('co5', 'contribution', 'Support a community initiative', 'دعم مبادرة مجتمعية', ['social']),

    // Marriage (optional)
    H('ma1', 'marriage', 'Quality time with my spouse', 'وقت نوعي مع شريك الحياة', 3),
    H('ma2', 'marriage', 'A kind word or compliment', 'كلمة طيبة أو مديح', 7),
    H('ma3', 'marriage', 'Listen fully, without interrupting', 'الإصغاء الكامل دون مقاطعة', 3),
    M('ma4', 'marriage', 'Plan an outing or trip for two', 'التخطيط لنزهة أو رحلة لشخصين', ['fun']),
    M('ma5', 'marriage', 'Prepare a surprise or gift', 'تحضير مفاجأة أو هدية')
  ];

  // ---------- Motivational messages ----------
  const QUOTES = [
    { en: 'Small steps every day add up to a big change by the end of the year.', ar: 'الخطوات الصغيرة كل يوم تصنع تغييرًا كبيرًا مع نهاية العام.' },
    { en: "Your wheel doesn't need to be perfect — it needs to keep rolling.", ar: 'لا تحتاج عجلتك أن تكون مثالية، بل أن تستمر في الدوران.' },
    { en: 'One point higher in one domain lifts your whole wheel.', ar: 'درجة واحدة إضافية في مجال واحد ترفع عجلتك كلها.' },
    { en: 'Who strives, finds; who sows, reaps.', ar: 'من جدّ وجد، ومن زرع حصد.' },
    { en: 'Consistency beats intensity. Show up today, even with one step.', ar: 'الاستمرار أهم من الاندفاع. احضر اليوم ولو بخطوة واحدة.' },
    { en: 'Today is a new page — write one good line on it.', ar: 'اليوم صفحة جديدة، فاكتب فيها سطرًا جميلًا.' },
    { en: 'Progress, not perfection.', ar: 'التقدّم لا الكمال.' },
    { en: "Look at how far you've come, not only how far you have to go.", ar: 'انظر إلى ما قطعته من طريق، لا إلى ما تبقّى فقط.' },
    { en: 'A balanced wheel makes a smoother ride.', ar: 'العجلة المتوازنة تجعل الرحلة أسهل.' },
    { en: 'Every completed activity is a promise kept to yourself.', ar: 'كل نشاط تنجزه وعدٌ تفي به لنفسك.' },
    { en: 'Rain begins with a single drop.', ar: 'أول الغيث قطرة، ثم ينهمر.' },
    { en: 'Your future self is waiting — make them proud.', ar: 'ذاتك المستقبلية تنتظرك، فاجعلها فخورة بك.' },
    { en: 'Rest is part of the plan, not a break from it.', ar: 'الراحة جزء من الخطة، لا خروج عنها.' },
    { en: 'Focus on the domain that matters most — the rest will follow.', ar: 'ركّز على المجال الأهم، وستلحق به بقية المجالات.' },
    { en: "Don't compare your wheel to others'. Compare it to last month's.", ar: 'لا تقارن عجلتك بعجلات الآخرين، قارنها بعجلتك في الشهر الماضي.' },
    { en: 'Motivation gets you started; habits keep you going.', ar: 'الحماس يبدأ معك، والعادة تُكمل الطريق.' },
    { en: 'Ten minutes today beats ten hours "someday".', ar: 'عشر دقائق اليوم خير من عشر ساعات "يومًا ما".' },
    { en: 'Be patient: seeds take time before they bloom.', ar: 'اصبر، فالبذور تحتاج وقتًا قبل أن تُزهر.' },
    { en: 'Celebrate small wins — they build the big ones.', ar: 'احتفل بالانتصارات الصغيرة، فهي تبني الكبيرة.' },
    { en: '"God loves that when one of you does a deed, they do it with excellence." (Hadith)', ar: '«إن الله يحب إذا عمل أحدكم عملًا أن يتقنه» (حديث شريف)' },
    { en: 'Take care of yourself — you are the hub of your wheel.', ar: 'اعتنِ بنفسك، فأنت محور عجلتك.' },
    { en: 'A goal without a small daily action is only a wish.', ar: 'الهدف بلا خطوة يومية صغيرة يبقى مجرد أمنية.' },
    { en: 'Hard days count too. Showing up is the win.', ar: 'الأيام الصعبة تُحسب أيضًا، فمجرد الحضور انتصار.' },
    { en: 'Be proud of every point you gain — it was earned.', ar: 'افخر بكل درجة تكسبها، فقد استحققتها بجهدك.' }
  ];

  // ---------- Badges ----------
  const BADGES = [
    { key: 'first_step', icon: '🚀', name: { en: 'First Step', ar: 'الخطوة الأولى' }, desc: { en: 'Drew your first wheel', ar: 'رسمت عجلتك الأولى' } },
    { key: 'first_log', icon: '✅', name: { en: 'Off We Go', ar: 'انطلقنا' }, desc: { en: 'Logged your first activity', ar: 'سجّلت أول نشاط' } },
    { key: 'streak7', icon: '🔥', name: { en: 'On Fire', ar: 'متوهّج' }, desc: { en: '7-day activity streak', ar: '7 أيام متتالية من الإنجاز' } },
    { key: 'streak30', icon: '🏆', name: { en: 'Unstoppable', ar: 'لا يتوقف' }, desc: { en: '30-day activity streak', ar: '30 يومًا متتالية من الإنجاز' } },
    { key: 'checkin3', icon: '📅', name: { en: 'Steady Tracker', ar: 'متابع منتظم' }, desc: { en: 'Completed 3 check-ins', ar: 'أكملت 3 مراجعات' } },
    { key: 'deep', icon: '🔍', name: { en: 'Deep Diver', ar: 'الغوص العميق' }, desc: { en: 'Completed a deep assessment', ar: 'أكملت تقييمًا معمّقًا' } },
    { key: 'milestone', icon: '🎯', name: { en: 'Milestone!', ar: 'هدف محقّق' }, desc: { en: 'Completed your first milestone', ar: 'أنجزت أول هدف' } },
    { key: 'target', icon: '⭐', name: { en: 'Target Reached', ar: 'بلغت الهدف' }, desc: { en: 'Reached the target in a domain', ar: 'وصلت إلى هدفك في أحد المجالات' } },
    { key: 'rising', icon: '📈', name: { en: 'Rising', ar: 'في صعود' }, desc: { en: 'Overall score up by 1 point', ar: 'ارتفع معدلك العام درجة كاملة' } },
    { key: 'balanced', icon: '⚖️', name: { en: 'Balanced Wheel', ar: 'عجلة متوازنة' }, desc: { en: 'All domains 6+ and close together', ar: 'كل المجالات 6 فأكثر ومتقاربة' } },
    { key: 'all_round', icon: '🌈', name: { en: 'All-Rounder', ar: 'شامل' }, desc: { en: 'An active activity in every domain', ar: 'نشاط فعّال في كل مجال' } },
    { key: 'safe', icon: '🛡️', name: { en: 'Safe & Sound', ar: 'في أمان' }, desc: { en: 'Saved your first backup', ar: 'حفظت أول نسخة احتياطية' } }
  ];

  const COLORS = ['#22c55e', '#a855f7', '#3b82f6', '#eab308', '#ef4444', '#ec4899', '#06b6d4', '#f97316', '#14b8a6', '#a16207', '#65a30d', '#f43f5e', '#6366f1', '#0ea5e9', '#84cc16', '#64748b'];
  const ICONS = ['⭐', '🎯', '🏃', '🍎', '🧘', '🎵', '✈️', '🐾', '🌍', '🛠️', '🎓', '🙏', '💡', '🌟', '🏅', '📖', '🧩', '☕', '🚗', '💻'];

  window.LW_DATA = { DOMAINS, ACTIVITIES, QUOTES, BADGES, COLORS, ICONS };
})();
