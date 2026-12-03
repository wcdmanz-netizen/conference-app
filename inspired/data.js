// inspirED ANZ 2026 — transcribed from the official programme PDF (3 December 2026, QUT Gardens Point, Brisbane).
// LinkedIn handles (li) matched by name + institution/role via LinkedIn people search, 3 Dec 2026.
// Building positions and entrances from OpenStreetMap (© OpenStreetMap contributors).
window.INSPIRED = {
  title: 'inspirED ANZ 2026',
  date: '2026-12-03',
  // Running late? Set minutes (e.g. 15) and every session shifts; the app shows the printed time as "was …".
  // Set back to 0 to return to the printed programme.
  delay: { minutes: 15, note: 'The programme is running about 15 minutes behind. Times below are updated.' },
  venue: 'Queensland University of Technology, Gardens Point, Brisbane',

  buildings: {
    Z: {
      name: 'Z Block', levels: 13,
      center: [-27.477787, 153.027663],
      entrances: [[-27.477743, 153.027713], [-27.477610, 153.027548]],
      outline: '-0.00759/0.00757 -0.00759/0.00772 -0.00763/0.00776 -0.00775/0.00772 -0.00782/0.00794 -0.00790/0.00785 -0.00795/0.00782 -0.00801/0.00768 -0.00799/0.00743 -0.00791/0.00736 -0.00763/0.00753 -0.00759/0.00757',
    },
    B: {
      name: 'B Block', levels: 7,
      center: [-27.476188, 153.028447],
      entrances: [[-27.476101, 153.028512], [-27.476203, 153.028335], [-27.476402, 153.028717]],
      outline: '-0.00644/0.00838 -0.00645/0.00860 -0.00640/0.00872 -0.00634/0.00876 -0.00610/0.00851 -0.00602/0.00844 -0.00595/0.00829 -0.00598/0.00826 -0.00610/0.00828 -0.00622/0.00836',
    },
  },

  // Where things happen. "inside" is the last-50-metres guidance once you reach the building.
  places: {
    gibson: { name: 'Gibson Room', building: 'Z', level: 10, room: '1064', inside: 'Take the lifts to Level 10. The Gibson Room is Room 1064.' },
    reg: { name: 'Registration desk', building: 'Z', level: 10, room: 'foyer', inside: 'Take the lifts to Level 10. Registration is in the foyer outside Room 1064.' },
    foyer: { name: 'Foyer (Room 400)', building: 'Z', level: 4, room: '400', inside: 'Take the lifts to Level 4 and head to Room 400.' },
    b223: { name: 'Room 223', building: 'B', level: 2, room: '223', inside: 'Go up to Level 2. Breakout rooms 223–226 are together on that level.' },
    b224: { name: 'Room 224', building: 'B', level: 2, room: '224', inside: 'Go up to Level 2. Breakout rooms 223–226 are together on that level.' },
    b225: { name: 'Room 225', building: 'B', level: 2, room: '225', inside: 'Go up to Level 2. Breakout rooms 223–226 are together on that level.' },
    b226: { name: 'Room 226', building: 'B', level: 2, room: '226', inside: 'Go up to Level 2. Breakout rooms 223–226 are together on that level.' },
  },

  people: {
    ames: { li: 'drkateames', name: 'Dr Kate Ames', role: 'President', org: 'Australasian Council for Open & Digital Education (ACODE)', bio: 'Kate Ames, PhD, is President of ACODE. Her career spans university leadership, program evaluation, governance and Defence.' },
    selvaratnam: { li: 'ratna-malar-selvaratnam', name: 'Associate Professor Ratna Selvaratnam', role: 'Associate Professor & Manager, Learning Innovation', org: 'Edith Cowan University', bio: 'A leader in higher education with expertise in educational technologies and the liberal arts.' },
    gribble: { li: 'lynn-gribble', name: 'Associate Professor Lynn Gribble', role: '', org: 'UNSW Business School, UNSW Sydney', bio: 'Lynn Gribble (she/her) is nationally and internationally recognised for her thought leadership in AI teaching and learning and digital innovation practices, which have won multiple awards. Most recently that work has focused on designing teaching and assessment in the face of rapidly developing Artificial Intelligence alongside consulting to numerous governments on the impacts of AI in educational settings.' },
    wiese: { li: 'kristin-wiese-a25876a1', name: 'Dr Kristin Wiese', role: 'Director of Learning Experience', org: 'Western Sydney University', bio: 'Her two-decade career began as an academic, then moved into leadership in learning and teaching, sustainability education and student leadership and employability. At Western she led the Engaged Teaching Transformation Project, embedding relational pedagogy institution-wide and is now leading the digital transformation of the learning experience. She is a Principal Fellow of the HEA and two-time ALTC award recipient.' },
    lee: { li: 'josephine-jo-lee-b5759b2', name: 'Josephine Lee', role: 'Professional Teaching Fellow', org: 'University of Auckland Business School', bio: 'Professional Teaching Fellow in Information Systems and Operations Management. Before entering academia, she worked as a Senior Systems Engineer in Australia and Singapore. Her teaching focuses on business analysis and digital transformation, and she mentors colleagues and students while strengthening industry partnerships to prepare graduates for evolving IT careers.' },
    smits: { li: 'pietersmits', name: 'Pieter J. Smits', role: 'Product Manager', org: 'Portflow by Drieam', bio: 'With a background in Educational Science and Technology, Pieter has a passion for propelling learner agency in education through awesome EdTech. He has worked in EdTech since 2014, always aiming to stimulate intrinsic student motivation in engaging digital learning environments.' },
    palmer: { li: 'edward-palmer-52b594a', name: 'Professor Edward Palmer', role: 'Professor of Educational Technology and Media', org: 'Adelaide University', bio: 'An educational technology expert whose work explores the intersection of education, emerging technologies and industry, with particular expertise in artificial intelligence, virtual and extended reality, digital learning and assessment.' },
    riddle: { li: 'mattriddle', name: 'Matt Riddle', role: 'Deputy Director, Learning Design Futures', org: 'CQUniversity', bio: 'An expert in educational innovation with over 25 years’ experience, focused on improving learners’ lives through emerging technologies and learning space design, both physical and virtual. Roles include Director of Learning Experiences at Curio, acting Pro Vice-Chancellor at La Trobe University, and Research Associate at the University of Cambridge.' },
    bacon: { li: 'baconrachel', name: 'Professor Rachel Bacon', role: 'Professor of Nutrition and Dietetics', org: 'CQUniversity', bio: 'Head of Course for Dietetics and project lead for the review of the National Competency Standards for Dietitians in Australia. Her research focuses on programmatic assessment, interprofessional education, and Aboriginal and Torres Strait Islander perspectives in curricula.' },
    pevy: { li: 'lucaspevy', name: 'Lucas Pevy', role: 'Senior Sales Executive', org: 'D2L', bio: '' },
    white: { li: 'amandawwhite', name: 'Dr Amanda White OAM', role: 'Associate Professor', org: 'UTS Business School', bio: 'Associate Professor in Accounting who has spent two decades experimenting with ways to support students’ complex lives. Her teaching centres on care, connection, accessible learning and peer support.' },
    briese: { li: 'jennie-briese-9b31a729a', name: 'Jennie Briese', role: 'Lecturer, Social Work and Human Services', org: 'Queensland University of Technology', bio: 'A Giabal woman who uses Indigenous knowledge-sharing approaches to develop meaningful relationships that support student learning, professional growth, and authentic engagement.' },
    kirubaharan: { li: 'dhayani-kirubaharan-925056212', name: 'Dr Dhayani Kirubaharan', role: 'Lecturer / PRME Ambassador, Department of Accounting', org: 'Monash Business School, Monash University', bio: 'An education-focused Lecturer in Accounting passionate about making learning personal, relational and future-focused, and helping students develop judgement, adaptability and ethical awareness.' },
    ma: { li: 'linlin-ma-b0621a3a', name: 'Dr Linlin Ma', role: 'Senior Lecturer', org: 'Griffith University', bio: 'Program Director for the Bachelor of Biomedical Science, teaching across biomolecular science, biotechniques and pharmacology.' },
    vrbik: { li: 'paulvrbik', name: 'Dr Paul Vrbik', role: 'Senior Lecturer (Teaching Focused), EECS', org: 'The University of Queensland', bio: 'Originally a researcher in computer algebra, he now focuses on teaching programming to beginners, with an emphasis on live coding, innovative assessment, accessibility and practical technology.' },
    eberhard: { li: 'andrew-eberhard-9001791', name: 'Andrew Eberhard', role: 'Director, Graduate School of Management', org: 'University of Auckland Business School', bio: 'Teaches data visualisation, with a particular interest in active learning, critical thinking and practical approaches to student engagement. Recipient of the Prime Minister’s Supreme Award for Tertiary Teaching Excellence.' },
    dekel: { li: 'assaf-dekel-12223510', name: 'Assaf Dekel', role: 'Teaching Specialist, Department of Finance', org: 'The University of Melbourne', bio: 'Extensive teaching experience across finance, business statistics, management accounting, mathematics, computer science and sustainable commerce.' },
    courtnage: { li: 'corene-courtnage-96681a439', name: 'Corene Courtnage', role: 'First Year College', org: 'Victoria University', bio: 'Unit convenor for dual-degree midwifery units, with an extensive midwifery career in the UK and Australia.' },
    huf: { name: 'Julie Huf', role: 'First Year College', org: 'Victoria University', bio: 'Academic teaching scholar who combines teaching with clinical midwifery practice; convenes Foundations of Nursing and Midwifery 1.' },
    wan: { li: 'isaacwkc', name: 'Isaac Ka Chun Wan', role: 'Instructional Designer, Centre for Education Innovation', org: 'The Hong Kong University of Science and Technology', bio: 'Provides pedagogical recommendations and training for faculty, focusing on integrating AI and active learning technologies.' },
    co: { li: 'jessco', name: 'Associate Professor Jess Co', role: 'Associate Professor (Education-Focused)', org: 'Monash Business School, Monash University', bio: 'Senior Fellow of the HEA whose redesign of first-year Introduction to Management has won Dean’s, Vice-Chancellor’s and AAUT awards.' },
    emery: { li: 'kirsty-emery-023280215', name: 'Kirsty Emery', role: 'Medical Scientist & casual academic', org: 'Flinders University', bio: 'Interested in health equity and rural and remote health; helped transition a topic to an online format.' },
    minotti: { li: 'mminotti', name: 'Michael-Benjamin Minotti', role: 'Learning Designer, BU Virtual', org: 'Boston University', bio: 'Over 15 years of design experience with expertise in team-based active learning.' },
    huffman: { li: 'monica-huffman-b089a0163', name: 'Monica Huffman', role: 'Instructional Technologist', org: 'UC Irvine', bio: 'Supports faculty at the Paul Merage School of Business with Canvas-based course design, accessibility and student-centred learning.' },
    pillay: { li: 'dr-nuddy-pillay-sfhea-53a17928', name: 'Dr Nuddy Pillay', role: 'Professional Teaching Fellow', org: 'University of Auckland Business School', bio: 'Senior Fellow of Advance HE whose work focuses on inclusive, feedback-rich and AI-enabled learning design for learners transitioning into university study.' },
    nguyen: { li: 'thoa-mai-phuoc-nguyen', name: 'Thoa Mai Phuoc Nguyen', role: 'Senior Learning Designer', org: 'RMIT University', bio: 'Specialises in curriculum design and digital pedagogy across HE and VET.' },
    brotja: { name: 'Dr Penny Brotja', role: 'Course Coordinator', org: 'RMIT University', bio: 'Lecturer in Sensory Evaluation and Entrepreneurship in Nutrition and Food, with industry experience as a Sensory Scientist and Insights and Innovation Manager.' },
  },

  sessions: [
    { id: 'reg', start: '09:00', end: '09:30', type: 'break', title: 'Registration & walk-in', place: 'reg', abs: 'Check in, collect your name badge, then enjoy refreshments and time to connect.' },
    { id: 'k1', start: '09:30', end: '10:15', type: 'keynote', label: 'Opening keynote', title: 'Beyond Watching: Relational Pedagogy, Integrity and the integration of EdTech as knowing practice in higher education', place: 'gibson', people: ['ames'],
      abs: 'The doctorate began as a licence to teach, earned through apprenticeship, yet as higher education scaled, the teacher-student relationship became optional and our technology spending has shifted to watching students rather than knowing them. This presentation asks vendors, academics and leaders how EdTech can protect and extend the relationships through which learning is verified.' },

    { id: 'am1', start: '10:15', end: '11:15', type: 'workshop', label: 'Morning workshop', title: 'Curriculum-Integrated AI Hackathons (CIAHP) – preparing our students for work', place: 'b223', people: ['gribble'],
      abs: 'How hackathons engaged students and put technology in its designated space during learning. Students worked technology free, then augmented their work with AI learning principles of responsible and ethical AI use — keeping learning friction while preparing students for future workforce requirements.' },
    { id: 'am2', start: '10:15', end: '11:15', type: 'workshop', label: 'Morning workshop', title: 'Designing for the Moments that Matter: Embedding relational pedagogy in the digital learning environment', place: 'b224', people: ['wiese'],
      abs: 'Workshop the relational ‘Moments that Matter’ most to students and explore how you can design this into every layer of the digital learning environment, from templates to analytics.' },
    { id: 'am3', start: '10:15', end: '11:15', type: 'workshop', label: 'Morning workshop', title: 'AI Anxiety to AI Agency: Reimagining Learning and Assessment in a Core Undergraduate Information Systems Course', place: 'b225', people: ['lee'],
      abs: 'A phased pilot in a core course anchoring the undergraduate Information Systems major, exploring how AI-supported co-creation and Cogniti-based stakeholder simulations shifted students from uncertainty towards purposeful AI agency.' },
    { id: 'am4', start: '10:15', end: '11:15', type: 'workshop', label: 'Morning workshop', title: 'Beyond securing tasks: a whole-of-course portfolio approach to assurance of learning', place: 'b226', people: ['smits'],
      abs: 'GenAI has made it clear that the link between a submitted assignment and proof of learning is foundationally flawed. Securing every siloed task won’t fix that; assuring learning across the whole course (program) will.' },

    { id: 'fair', start: '11:30', end: '12:15', type: 'fair', label: 'Use-case fair & morning tea', title: 'Use-case fair & morning tea', place: 'foyer',
      people: ['eberhard', 'dekel', 'courtnage', 'huf', 'wan', 'co', 'emery', 'minotti', 'huffman', 'pillay', 'nguyen', 'brotja'],
      abs: 'An interactive poster session. Meet the educators behind practical, real-world applications from across ANZ and beyond.',
      posters: [
        { people: ['eberhard'], title: 'Teaching Critical Thinking at Scale Through Peer Feedback' },
        { people: ['dekel'], title: 'Developing Feedback Literacy at Scale. The ExamBuddy! Assessment Program: lessons from a multi-semester peer assessment program using FeedbackFruits in a large undergraduate finance cohort' },
        { people: ['courtnage', 'huf'], title: 'Growing Stronger Teams, Building Clinical Confidence: Preparing First-Year Nursing and Midwifery Students for Professional Practice' },
        { people: ['wan'], title: 'Enhancing AI literacy: handling AI bias, hallucinations and cognitive offloading' },
        { people: ['co'], title: 'Did Anyone Read the Case? Scaffolding Case Preparation for First-Year Management Students' },
        { people: ['emery'], title: 'Multiple lenses, one reality: Teaching Comparative Evaluation Skills in Postgraduate Public Health' },
        { people: ['minotti'], title: 'Exploring red flag legal issues through podcast and peer discussion' },
        { people: ['huffman'], title: 'Team-based asynchronous critique of live presentations' },
        { people: ['pillay'], title: 'Fairness through feedback: AI-supported group member evaluation for teamwork assessment' },
        { people: ['nguyen', 'brotja'], title: 'From Peer Evaluation to Academic Judgement: Using FeedbackFruits Group Member Evaluation to Support Fair Assessment Decisions' },
      ] },
    { id: 'ldc', start: '12:30', end: '13:00', type: 'plenary', label: 'Awards', title: 'LDC Awards ceremony', place: 'gibson', abs: 'The global winners of this year’s Learning Design Community Awards revealed.' },
    { id: 'lunch', start: '13:00', end: '14:00', type: 'break', title: 'Lunch', place: 'foyer' },

    { id: 'pm1', start: '14:00', end: '15:00', type: 'workshop', label: 'Afternoon workshop', title: 'An AI-first approach for assessment, assurance of learning and academic work', place: 'b223', people: ['palmer'],
      abs: 'As AI continues to reshape higher education, what role do humans play in assessment? This session explores the value of human judgement, expertise and lived experience in a landscape where AI increasingly shapes learning and assessment practice.' },
    { id: 'pm2', start: '14:00', end: '15:00', type: 'workshop', label: 'Afternoon workshop', title: 'Reimagining Learning and Assessment for the Age of AI', place: 'b224', people: ['riddle', 'bacon'],
      abs: 'AI has made many educators anxious about assessment, but it also gives us a reason to rethink how we design learning. A hands-on, future-focused workshop on how learning and assessment can be redesigned for real students and the lives they lead, through three lenses: space, time and agency.' },
    { id: 'pm3', start: '14:00', end: '15:00', type: 'workshop', label: 'Panel discussion', title: 'Relational Pedagogy in Practice: Building Trust for Learning', place: 'b225', people: ['white', 'briese', 'kirubaharan', 'ma', 'vrbik'],
      abs: 'Educators have less and less class time with students — time that is critical in building strong relationships for the hard work of learning. A panel on how educators from a wide variety of disciplines build care and relational pedagogy into their classrooms. Moderated by Dr Amanda White OAM.' },
    { id: 'pm4', start: '14:00', end: '15:00', type: 'workshop', label: 'Afternoon workshop', title: 'Connected learning with D2L', place: 'b226', people: ['pevy'],
      abs: 'How a connected learning environment can support educators and students across the whole learning experience, with time for questions and discussion.' },

    { id: 'k2', start: '15:00', end: '15:45', type: 'keynote', label: 'Closing keynote', title: 'Building a Connected Learning Technology Ecosystem', place: 'gibson', people: ['selvaratnam'],
      abs: 'How curriculum design, interoperable systems and trustworthy learning evidence work together to support student progression and demonstrate achievement. Portflow and FeedbackFruits illustrate how integrated platforms can collect validated evidence of student capability to support longitudinal portfolios and holistic assessment.' },
    { id: 'drinks', start: '16:00', end: '17:00', type: 'break', title: 'Drinks & networking', place: 'gibson' },
  ],
};
