export type HomeContent = {
  latest: string[];
  featured: {category: string; title: string; summary: string; date: string; readTime: string};
  updates: {title: string; meta: string}[];
  jobs: {title: string; department: string; vacancies: string; qualification: string; deadline: string; status: string}[];
  resources: {title: string; description: string}[];
  employee: {title: string; meta: string}[];
  schemes: {title: string; meta: string}[];
};

export const homeContent: Record<'gu' | 'en', HomeContent> = {
  gu: {
    latest: ['ભરતી માહિતી ચકાસવાની ૫ જરૂરી બાબતો', 'પરીક્ષાની તૈયારી માટે સાપ્તાહિક આયોજન', 'સરકારી પરિપત્ર વાંચવાની સરળ રીત'],
    featured: {category: 'માર્ગદર્શિકા', title: 'સરકારી ભરતીની માહિતી સાચી છે કે નહીં — કેવી રીતે ચકાસશો?', summary: 'સત્તાવાર જાહેરાત, અરજીની તારીખો અને વેબસાઇટ લિંક ઓળખવા માટેની વ્યવહારુ માર્ગદર્શિકા. ગેરમાર્ગે દોરતી પોસ્ટથી બચવા માટે સરળ ચેકલિસ્ટ.', date: '૬ ડિસેમ્બર ૨૦૨૬', readTime: '૬ મિનિટનું વાંચન'},
    updates: [
      {title: 'સત્તાવાર ભરતી જાહેરાત ઓળખવાની ચેકલિસ્ટ', meta: 'ભરતી માર્ગદર્શિકા'},
      {title: 'અભ્યાસ માટે દરરોજનો સમય કેવી રીતે ગોઠવવો', meta: 'પરીક્ષા તૈયારી'},
      {title: 'પરિણામ અને આન્સર કી વચ્ચેનો તફાવત', meta: 'સમજૂતી'},
      {title: 'સરકારી ઠરાવમાં મહત્વની માહિતી ક્યાં શોધવી', meta: 'કર્મચારી માર્ગદર્શન'}
    ],
    jobs: [
      {title: 'નમૂના ભરતી A', department: 'વિભાગનો નમૂનો', vacancies: '—', qualification: 'સત્તાવાર સૂચના જુઓ', deadline: 'નમૂના તારીખ', status: 'ચકાસણી બાકી'},
      {title: 'નમૂના ભરતી B', department: 'વિભાગનો નમૂનો', vacancies: '—', qualification: 'સત્તાવાર સૂચના જુઓ', deadline: 'નમૂના તારીખ', status: 'ચકાસણી બાકી'},
      {title: 'નમૂના ભરતી C', department: 'વિભાગનો નમૂનો', vacancies: '—', qualification: 'સત્તાવાર સૂચના જુઓ', deadline: 'નમૂના તારીખ', status: 'ચકાસણી બાકી'}
    ],
    resources: [
      {title: 'દૈનિક વર્તમાન પ્રવાહ', description: 'મહત્વના સમાચારને પરીક્ષાલક્ષી સંદર્ભ સાથે સમજવાની જગ્યા.'},
      {title: 'ગુજરાતી જનરલ નોલેજ', description: 'ગુજરાત, ભારત અને વિશ્વ વિશે વિષયવાર અભ્યાસ નોંધો.'},
      {title: 'જૂના પ્રશ્નપત્રો', description: 'પરીક્ષાના પ્રકાર પ્રમાણે ગોઠવાયેલ પ્રશ્નપત્ર સંગ્રહ.'},
      {title: 'અભ્યાસ PDF', description: 'સ્રોત અને સુધારાની તારીખ સાથે ચકાસાયેલ અભ્યાસ સામગ્રી.'},
      {title: 'દૈનિક ક્વિઝ', description: 'ટૂંકી સ્વ-ચકાસણી માટેનું ભાવિ ઇન્ટરેક્ટિવ મોડ્યુલ.'},
      {title: 'પરીક્ષા આયોજન', description: 'સિલેબસ, પુનરાવર્તન અને પ્રેક્ટિસ માટે વ્યવહારુ યોજનાઓ.'}
    ],
    employee: [
      {title: 'પગાર અને પગારપંચના દસ્તાવેજ કેવી રીતે વાંચવા', meta: 'પગલું-દર-પગલું માર્ગદર્શન'},
      {title: 'કોન્ટ્રાક્ટ અને આઉટસોર્સ કર્મચારીઓ માટે સ્રોત', meta: 'સત્તાવાર પરિપત્ર શોધ માર્ગદર્શન'},
      {title: 'EPF અને ESIC: મૂળભૂત માહિતી', meta: 'સમજૂતી'}
    ],
    schemes: [
      {title: 'યોજનાની પાત્રતા કેવી રીતે તપાસવી', meta: 'અરજી પહેલાંની ચેકલિસ્ટ'},
      {title: 'લાભ, દસ્તાવેજ અને અરજીના પગલાં', meta: 'વ્યવહારુ માર્ગદર્શન'},
      {title: 'સત્તાવાર યોજના વેબસાઇટ ઓળખવાની રીત', meta: 'ડિજિટલ સુરક્ષા'}
    ]
  },
  en: {
    latest: ['Five checks before trusting a job notice', 'A weekly exam-preparation plan', 'How to read a government circular'],
    featured: {category: 'Practical guide', title: 'How can you verify whether a government job notice is genuine?', summary: 'A practical guide to checking official notices, application dates, and website links—with a simple checklist for avoiding misleading social posts.', date: '6 December 2026', readTime: '6 minute read'},
    updates: [
      {title: 'A checklist for identifying official recruitment notices', meta: 'Jobs guide'},
      {title: 'How to build a realistic daily study schedule', meta: 'Exam preparation'},
      {title: 'The difference between results and answer keys', meta: 'Explainer'},
      {title: 'Where to find key details in a government resolution', meta: 'Employee guide'}
    ],
    jobs: [
      {title: 'Sample recruitment A', department: 'Sample department', vacancies: '—', qualification: 'See official notice', deadline: 'Sample date', status: 'Awaiting verification'},
      {title: 'Sample recruitment B', department: 'Sample department', vacancies: '—', qualification: 'See official notice', deadline: 'Sample date', status: 'Awaiting verification'},
      {title: 'Sample recruitment C', department: 'Sample department', vacancies: '—', qualification: 'See official notice', deadline: 'Sample date', status: 'Awaiting verification'}
    ],
    resources: [
      {title: 'Daily current affairs', description: 'Important news explained with exam-relevant context.'},
      {title: 'Gujarati general knowledge', description: 'Topic-wise notes about Gujarat, India, and the world.'},
      {title: 'Previous question papers', description: 'An exam-wise collection designed for focused practice.'},
      {title: 'Study PDFs', description: 'Verified material with a source and revision date.'},
      {title: 'Daily quiz', description: 'A future interactive module for quick self-assessment.'},
      {title: 'Exam planning', description: 'Practical plans for syllabus coverage, revision, and practice.'}
    ],
    employee: [
      {title: 'How to read pay and pay-commission documents', meta: 'Step-by-step guide'},
      {title: 'Resources for contractual and outsourced employees', meta: 'Finding official circulars'},
      {title: 'EPF and ESIC: the essentials', meta: 'Explainer'}
    ],
    schemes: [
      {title: 'How to check scheme eligibility', meta: 'Pre-application checklist'},
      {title: 'Benefits, documents, and application steps', meta: 'Practical guide'},
      {title: 'How to identify an official scheme website', meta: 'Digital safety'}
    ]
  }
};
