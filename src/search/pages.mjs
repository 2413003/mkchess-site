/*
  What people can find with the site's search, and the words they might type to find it.

  After any change here, or to the words on a page, run  node tools/make-search.mjs  (it explains how it all works).

  Each line is one thing search can find.
    session  its key in assets/js/sessions.js. The name, place, next date and cancellations come from there, live.
    url      where it leads, from the top of the site. "#membership" is a section of the home page.
    title    what it is called, and
    line     the small grey line under it.
    icon     the picture beside it (sessions have a photo instead: assets/images/search).
    words    other words people might type for it. Capitals don't matter. Near misses in spelling are caught without help.
    says     facts from that page that can be shown as the answer to a search: 'answer', ['question', 'answer'], or
             ['question', 'answer', 'other words for it']. An answer must be the page's own words: the tool checks, so search
             can never say what the site doesn't. (One as short as "Yes" or "No, only players" is shown with its question.)
             A 1 after those puts it above a session's own answer to the same question, as it is the rule for them all.
    faq      the page's questions live in another repo and show in a frame on it: check "says" there as well.
    read     take the facts from the page itself (session pages, Schools and the job pages).

  Not here, so never found: Food (not open yet), lessons (not on sale yet), and the old sections nothing links to.
*/

const EVERY = 'next upcoming today tonight tomorrow week day days time times start starts finish end ends venue venues location locations evening night meet meetup';
const KIDS = 'kids kid children child childrens junior juniors family families young youth teen teens teenager teenagers student students son daughter';
const PLAY = 'play playing player players game games casual friendly friendlies opponent opponents practice practise social friends';

export const PAGES = [
  // Sessions
  { session: 'bletchley', url: 'bletchley/', read: true,
    words: `${EVERY} ${KIDS} ${PLAY} wednesday wednesdays wed weds monthly first mk3 scit college selwyn grove` },
  { session: 'badminton', url: 'national-badminton-centre/', read: true,
    words: `${EVERY} ${KIDS} ${PLAY} thursday thursdays thu thur thurs monthly second nbc center mk8 loughton lodge great holm bradwell road courtside lounge` },
  { session: 'learn', url: 'unity-place/', read: true,
    words: `${EVERY} ${KIDS} lesson lessons coach coaches coaching teacher teachers teach teaching taught tuition tutor training class classes course courses beginner beginners novice improve improver improvers better friday fridays fri monthly last mk9 grafton gate central city centre center gary kenworthy dominic bartram fide master` },
  { session: 'lionsun', url: 'lion-and-sun/', read: true,
    words: `${EVERY} ${PLAY} adult adults grown ups over 18 18s pub pubs bar tavern wolverton stonebridge twizel close weekly thursday thursdays thu thur thurs mk13` },
  { session: 'sunday', url: 'willen-lake/', read: true,
    words: 'adult adults sunday sundays morning weekend cafe watersports mk15 paused' },

  // Joining in
  { url: '#membership', title: 'Membership', line: 'Free, £2.99 or £9.99 a month', icon: 'membership', faq: 'mkchess-faq-membership',
    words: 'member members join joining signup price prices pricing cost costs much fee fees pay payment subscription subscriptions subscribe plan plans pro free trial discount money monthly 2.99 9.99 upgrade',
    says: ['Access chess robots', 'Access chess clocks', 'Drop off juniors', 'Cancel anytime', 'Priority matchmaking',
      ['', 'Priority 1:1 Coaching during Play/Learn sessions', 'private one to one lesson lessons coach'],
      ['Do parents need an additional membership?', 'No, only players']] },
  { url: 'https://billing.stripe.com/p/login/00waEX8KCbq39Vua3W7Re00', title: 'Manage membership', line: 'Change plan or card, or cancel', icon: 'membership', on: '#membership',
    words: 'cancel cancelling cancellation stop end leave quit change update edit switch card payment method subscription plan billing invoice receipt' },
  { url: '#calendar', title: 'Calendar', line: 'Every session date', icon: 'calendar',
    words: 'date dates schedule timetable times hours month map cancelled canceled cancellation cancellations closed holiday holidays christmas easter halloween new year bank add google apple outlook reminder' },
  { url: 'schools/', title: 'School chess clubs', line: 'Primary schools within 10 miles of Milton Keynes', icon: 'learn', read: true,
    words: 'schools primary after skool teacher teachers headteacher head pupil pupils ks2 key stage extracurricular provider pta enquire enquiry insured insurance' },
  { url: '#volunteer', title: 'Volunteer', line: 'Set up, welcome and pair players', icon: 'volunteer', faq: 'mkchess-faq-volunteer',
    words: 'volunteers volunteering help helper helping host hosting unpaid community experience',
    says: [['What are the requirements?', 'Past attendance at our sessions and alignment with our values'],
      ['What is the process?', 'Application, shadow an existing volunteer at a session, then volunteer', 'apply'],
      ['Do I need to be good at chess?', 'No, there are no ability requirements, except for teaching'],
      ['How often should I volunteer?', "As often as you'd like. Most people volunteer about once a month"],
      ['Will you provide me with a reference?', 'Yes'],
      ['Can you facilitate Duke of Edinburgh volunteering?', 'Yes']] },
  { url: 'account/', title: 'Account', line: 'Sign in or join', icon: 'account',
    words: 'login log in signin sign signup up join register registration password forgot reset notifications newsletter mailing list unsubscribe reminders emergency contact details profile delete logout out' },

  // Jobs. Their pay is on their own pages, never here (Galen, 26 Dec 2026).
  { url: 'careers/', title: 'Careers', line: 'Open roles', icon: 'careers',
    words: 'career job jobs work working vacancy vacancies role roles hiring recruit recruiting recruitment employment apply application staff cv' },
  { url: 'careers/session-leader/', title: 'Session Leader', line: 'Job in Milton Keynes', icon: 'careers', read: true,
    words: 'job jobs work vacancy vacancies career careers role roles lead leading teach pay paid wage wages salary' },
  { url: 'careers/cook/', title: 'Cook', line: 'Job in Milton Keynes', icon: 'careers', read: true,
    words: 'job jobs work vacancy vacancies career careers role roles chef cooking kitchen pay paid wage wages salary' },

  // About
  { url: '#safety', title: 'Safety', line: 'Safeguarding, DBS checks and photography', icon: 'safety',
    words: 'safe safeguarding safeguard protection policy policies dbs checked secure welfare concern report',
    says: [['Can I drop off under-16s?', 'Under 16s can be dropped off at all-ages sessions, except Bletchley.', KIDS + ' parent stay', 1],
      ['Venues', 'All modern, clean, with staff on-hand, toilets, food, water and first-aid.', 'first aid medical injury'], ['Volunteers', 'All are DBS-Checked.'],
      'Always ask for consent when taking photography.', 'Everyone is accounted for with emergency contact info.',
      'We always aim to pair adults with adults and juniors with juniors.'] },
  { url: '#for-all', title: 'For all', line: 'Ages, abilities, neurodiversity and wheelchairs', icon: 'people',
    words: 'everyone inclusive inclusion accessible accessibility access disability disabled ability diversity',
    says: [['What ages?', 'We are open to all ages from age 6 to 99.', 'age old year years minimum youngest 3 4 5 6 7 8 9'], ['Abilities', 'From brand new beginner to advanced.'],
      'We can accommodate for the needs of neurodiverse players.', 'All our venues are wheelchair accessible.'] },
  { url: '#about', title: 'About MK Chess', line: 'Bringing people together', icon: 'info',
    words: 'who us organisation organization charity nonprofit non-profit company mission values' },
  { url: '#history', title: 'Our story', line: 'Started at the University of Buckingham in 2024', icon: 'info',
    words: 'history story founder founded founders started runs run galen butler owner university buckingham society' },
  { url: 'mailto:2413003@buckingham.ac.uk', title: 'Contact', line: '2413003@buckingham.ac.uk', icon: 'mail',
    words: 'email mail phone telephone number call ring text whatsapp message question questions ask enquire enquiry feedback complaint complain help support lost property refund partner sponsor' },
  { url: 'privacy/', title: 'Privacy', line: 'How MK Chess uses your information', icon: 'lock',
    words: 'policy cookies cookie data gdpr personal information analytics rights terms' },

  // Elsewhere
  { url: 'https://www.instagram.com/mk.chess', title: 'Instagram', line: '@mk.chess', icon: 'icon-85976685de3e4af37529a1ce5d57d2a7', words: 'insta ig social media photos pictures videos follow' },
  { url: 'https://www.facebook.com/mkchess.co.uk/', title: 'Facebook', line: 'mkchess.co.uk', icon: 'icon-a1eb5cac0cee3b05a40d856c98ce14a5', words: 'fb social media photos pictures follow' },
  { url: 'https://www.meetup.com/mk-chess-club/', title: 'Meetup', line: 'MK Chess Club', icon: 'icon-cb9b59fcd9f6a3010587f5383ada482d', words: 'social media group rsvp follow' },
  { url: 'https://www.linkedin.com/company/mkchess/', title: 'LinkedIn', line: 'MK Chess', icon: 'icon-bf393d6ea48a4e69e1ed58a3563b94a5', words: 'social media follow' },
];

/* Other ways of saying what the pages say. A fact with the word on the left in it is also found by the words on the right. */
export const SAME = {
  parking: 'park car cars drive driving', station: 'train trains rail railway travel', walk: 'walking', bike: 'cycle cycling bicycle',
  food: 'eat eating snack snacks meal meals dinner hungry cafe', drink: 'drinks coffee tea beer water', toilets: 'toilet loo loos wc bathroom restroom',
  wifi: 'internet', lift: 'elevator stairs disabled', wheelchair: 'wheelchairs disabled disability ramp mobility', neurodiverse: 'neurodiversity autism autistic adhd asd sen send special',
  ages: 'age old years minimum', parent: 'parents mum dad guardian accompany accompanied supervised unaccompanied alone leave', drop: 'dropping leave alone unaccompanied supervised', dropped: 'dropping leave alone unaccompanied supervised',
  sign: 'signup book booking reserve reservation ticket tickets register', bring: 'equipment own board boards', sets: 'set board boards pieces',
  new: 'novice never played start starting beginner beginners', beginners: 'novice never played start starting', dbs: 'crb vetted background', photography: 'photo photos picture pictures camera film filming video',
  free: 'cost price', costs: 'price', cost: 'free price fee pay money cash entry', usually: 'many busy attendance size', where: 'address postcode directions find map', robots: 'robot robotic', 'first-aid': 'medical', edinburgh: 'dofe', reference: 'references',
  often: 'monthly weekly frequency', hosted: 'host hosts', teaches: 'teacher coach', requirements: 'required qualification qualifications', hr: 'pay salary wage hourly',
};

/* Words that say nothing about what is wanted: every page here is about chess in Milton Keynes. Ignored unless there is nothing else. */
export const PLAIN = 'chess mk milton keynes club clubs session sessions event events the a an is are am was do does did i im id we you your my our me us to of in at on for and or can could would should will may might what whats how when where wheres who why which there theres it its be been have has had with any some please much long near nearby get got go going want need must allowed able ok okay like from which this that these those if by just really very one ones';
