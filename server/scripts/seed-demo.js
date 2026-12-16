// Made-up demo data so the local app doesn't look empty: students, members,
// marketplace items, services and cost-of-living numbers.
//   node scripts/seed-demo.js           adds the demo data (removes the old demo data first)
//   node scripts/seed-demo.js --chats   only (re)writes the demo conversations, the rest stays
//   node scripts/seed-demo.js --remove  removes it again
// Every demo account has an email starting with "demo-", so removing them
// also removes their items and services (cascade). Demo cost numbers have a
// source title starting with "DEMO" and get removed too.
// Only runs against a database on this computer, never in production.
require('dotenv').config({ quiet: true });
const bcrypt = require('bcrypt');
const prisma = require('../lib/prisma');
const { publicPoint } = require('../lib/location');

// All demo accounts share this password (local demo data only).
const DEMO_PASSWORD = 'demo-sidro-2026';

const dbUrl = process.env.DATABASE_URL || '';
if (process.env.NODE_ENV === 'production' || !/@(127\.0\.0\.1|localhost)[:/]/.test(dbUrl)) {
    console.error('seed-demo only runs against a local database.');
    process.exit(1);
}

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (n) => new Date(Date.now() - n * DAY);
const pick = (list, i) => list[i % list.length];

const CITIES = {
    Koper: [45.5469, 13.7294],
    Izola: [45.5398, 13.6604],
    Piran: [45.5283, 13.5683],
    Ljubljana: [46.0569, 14.5058],
    Maribor: [46.5547, 15.6459],
};
function pointIn(city, i) {
    const [lat, lng] = CITIES[city];
    // spread items a few hundred metres around the centre, the same way each run
    const latitude = lat + ((i * 37) % 19 - 9) * 0.0011;
    const longitude = lng + ((i * 53) % 23 - 11) * 0.0013;
    const pub = publicPoint(latitude, longitude);
    return { latitude, longitude, public_latitude: pub.latitude, public_longitude: pub.longitude };
}
const photo = (seed) => `https://picsum.photos/seed/sidro-${seed}/800/600`;

// ---------- people ----------

const STUDENTS = [
    { key: 'ana', fullname: 'Ana Novak', country: 'SI', city: 'Ljubljana', langs: ['sl', 'en', 'de'], faculty: 'Fakulteta za management', programme: 'Management', bio: 'Second year, always selling something before moving again.' },
    { key: 'marko', fullname: 'Marko Petrovski', country: 'MK', city: 'Skopje', langs: ['mk', 'en', 'sr'], faculty: 'FAMNIT', programme: 'Computer Science', bio: 'CS student from Skopje. I fix laptops and teach Python.' },
    { key: 'elena', fullname: 'Elena Stojanovska', country: 'MK', city: 'Bitola', langs: ['mk', 'en', 'sl'], faculty: 'Fakulteta za humanistične študije', programme: 'Translation', bio: 'Translator in training: Macedonian, English, Slovenian.' },
    { key: 'luka', fullname: 'Luka Kovačič', country: 'SI', city: 'Koper', langs: ['sl', 'en', 'it'], faculty: 'FAMNIT', programme: 'Mathematics', bio: 'Maths tutor, bike mechanic on weekends.' },
    { key: 'amina', fullname: 'Amina Hodžić', country: 'BA', city: 'Sarajevo', langs: ['bs', 'en', 'de'], faculty: 'Fakulteta za vede o zdravju', programme: 'Nutrition', bio: 'I cook too much and sell what I bake.' },
    { key: 'giulia', fullname: 'Giulia Rossi', country: 'IT', city: 'Trieste', langs: ['it', 'en', 'sl'], faculty: 'Fakulteta za turistične študije', programme: 'Tourism', bio: 'Erasmus from Trieste, here for the year.' },
    { key: 'oleh', fullname: 'Oleh Shevchenko', country: 'UA', city: 'Lviv', langs: ['uk', 'ru', 'en'], faculty: 'FAMNIT', programme: 'Bioinformatics', bio: 'Photographer and coder.' },
    { key: 'priya', fullname: 'Priya Sharma', country: 'IN', city: 'Pune', langs: ['hi', 'en'], faculty: 'Fakulteta za management', programme: 'International Business', bio: 'Master student. Happy to help new students settle in.' },
    { key: 'nikola', fullname: 'Nikola Jovanović', country: 'RS', city: 'Novi Sad', langs: ['sr', 'en', 'hr'], faculty: 'FAMNIT', programme: 'Computer Science', bio: 'I have a van. You have boxes.' },
    { key: 'sara', fullname: 'Sara Zupan', country: 'SI', city: 'Celje', langs: ['sl', 'en'], faculty: 'Pedagoška fakulteta', programme: 'Primary teaching', bio: 'Future teacher, Slovenian lessons for beginners.' },
];

const MEMBERS = [
    {
        key: 'tolmac', fullname: 'Mojca Bizjak', email: 'demo-tolmac@demo.test',
        profile: { display_name: 'Prevajanje Bizjak s.p.', headline: 'Court interpreter for Macedonian, Serbian and English', about: 'Certified translations of diplomas, birth certificates and police records for residence permits. Most documents ready in 3 working days.', provider_type: 'sole_trader', registration_number: '12345678', website: 'https://example.com', city: 'Koper', languages: ['sl', 'mk', 'sr', 'en'], status: 'approved' },
    },
    {
        key: 'selitve', fullname: 'Bojan Kralj', email: 'demo-selitve@demo.test',
        profile: { display_name: 'Selitve Obala d.o.o.', headline: 'Moving vans with two helpers, all over the coast', about: 'Small and big moves between Koper, Izola, Piran and Ljubljana. Students get the weekday rate any day.', provider_type: 'company', registration_number: '87654321', city: 'Koper', languages: ['sl', 'en', 'hr'], status: 'approved' },
    },
    {
        key: 'ucitelj', fullname: 'Tanja Mlakar', email: 'demo-ucitelj@demo.test',
        profile: { display_name: null, headline: 'Slovenian teacher with 12 years of experience', about: 'Slovenian for foreigners, from the first words to the B2 exam. Small groups or one to one.', provider_type: 'individual', city: 'Ljubljana', languages: ['sl', 'en', 'de'], status: 'approved' },
    },
    {
        key: 'cakalnica', fullname: 'Rok Vidmar', email: 'demo-cakalnica@demo.test',
        profile: { display_name: 'Rok Vidmar Photo', headline: 'Photos for CVs, LinkedIn and documents', about: 'Passport and CV photos in 15 minutes.', provider_type: 'sole_trader', registration_number: '11223344', city: 'Ljubljana', languages: ['sl', 'en'], status: 'pending' },
    },
];

// ---------- marketplace ----------

const ITEMS = [
    ['ana', 'IKEA desk, white, 120 cm', 'furniture', 'good', 35, 'Ljubljana', 'Rožna dolina dorms', 'Small scratch on the left side. You pick it up, I help carry it down.'],
    ['ana', 'Desk lamp with warm light', 'home', 'like_new', 8, 'Ljubljana', 'Rožna dolina dorms', 'Works perfectly, bulb included.'],
    ['marko', 'ThinkPad T480, 16 GB RAM', 'electronics', 'good', 290, 'Koper', 'near FAMNIT', 'Battery holds about 5 hours. New SSD, fresh Windows.'],
    ['marko', 'Mechanical keyboard (brown switches)', 'electronics', 'like_new', 40, 'Koper', 'near FAMNIT', 'Too loud for my roommate.'],
    ['elena', 'Slovenian for beginners A1 + workbook', 'books', 'good', 15, 'Koper', 'Študentski dom Koper', 'A few pencil notes, easy to erase.'],
    ['elena', 'Winter coat, size M', 'clothing', 'like_new', 25, 'Koper', 'Študentski dom Koper', 'Worn one winter. Very warm.'],
    ['luka', 'City bike, 26", with lock', 'bikes', 'fair', 70, 'Koper', 'Semedela', 'New brakes, the gears skip a bit on 3rd.'],
    ['luka', 'Calculus by Stewart (8th ed.)', 'books', 'good', 20, 'Koper', 'near FAMNIT', 'The one everyone needs in first year.'],
    ['amina', 'Rice cooker, 1.8 L', 'kitchen', 'good', 12, 'Izola', 'Izola centre', 'Makes rice for four.'],
    ['amina', 'Set of 6 plates and bowls', 'kitchen', 'good', 10, 'Izola', 'Izola centre', 'Simple white set, no chips.'],
    ['amina', 'Yoga mat and two blocks', 'sports', 'like_new', 15, 'Izola', 'Izola centre', 'Used a few times only.'],
    ['giulia', 'Vespa helmet, size S', 'sports', 'good', 30, 'Piran', 'Piran, near Tartinijev trg', 'Leaving after Erasmus, everything must go.'],
    ['giulia', 'Bookshelf, 5 shelves', 'furniture', 'good', 20, 'Piran', 'Piran, near Tartinijev trg', 'Easy to take apart.'],
    ['giulia', 'Espresso maker (moka, 3 cups)', 'kitchen', 'like_new', 9, 'Piran', 'Piran, near Tartinijev trg', 'Of course I had one.'],
    ['oleh', 'Canon EOS 600D with 18-55 lens', 'electronics', 'good', 180, 'Koper', 'Žusterna', 'Two batteries and a bag included.'],
    ['oleh', 'Monitor 24" Dell, full HD', 'electronics', 'good', 60, 'Koper', 'Žusterna', 'HDMI cable included.'],
    ['priya', 'Bedding set for single bed', 'home', 'new', 18, 'Koper', 'Študentski dom Koper', 'Bought two by mistake, still in the bag.'],
    ['priya', 'Acoustic guitar with soft case', 'music', 'good', 75, 'Koper', 'Študentski dom Koper', 'New strings last month.'],
    ['nikola', 'Office chair, adjustable', 'furniture', 'fair', 25, 'Ljubljana', 'Bežigrad', 'Armrest is a bit loose.'],
    ['nikola', 'Electric kettle', 'kitchen', 'good', 6, 'Ljubljana', 'Bežigrad', 'Boils fast.'],
    ['nikola', 'Raspberry Pi 4 (4 GB) with case', 'electronics', 'like_new', 45, 'Ljubljana', 'Bežigrad', 'Was going to build a home server, never did.'],
    ['sara', 'Children’s books in Slovenian (bundle of 10)', 'books', 'good', 12, 'Maribor', 'Maribor centre', 'Good for learning the language, honestly.'],
    ['sara', 'Rain boots, size 39', 'clothing', 'like_new', 10, 'Maribor', 'Maribor centre', 'You will need them here.'],
    ['sara', 'Standing mirror', 'home', 'good', 15, 'Maribor', 'Maribor centre', 'Tall, wooden frame.'],
    ['marko', 'Router TP-Link Archer', 'electronics', 'good', 15, 'Koper', 'near FAMNIT', 'For when the flat Wi-Fi is too slow.'],
    ['luka', 'Football, size 5', 'sports', 'worn', 5, 'Koper', 'Semedela', 'Still round.'],
    ['ana', 'Small fridge for a dorm room', 'kitchen', 'good', 55, 'Ljubljana', 'Rožna dolina dorms', 'Quiet, has a tiny freezer.'],
    ['oleh', 'Tripod, aluminium', 'electronics', 'good', 15, 'Koper', 'Žusterna', 'Up to 150 cm.'],
    ['priya', 'Laundry rack', 'home', 'good', 5, 'Koper', 'Študentski dom Koper', 'The flat has no dryer, so take it.'],
    ['elena', 'Lamp with fabric shade', 'home', 'fair', 0, 'Koper', 'Študentski dom Koper', 'Free, just come and get it.'],
];
const SOLD = new Set([3, 11, 19]);

// ---------- services ----------

// [owner key, category, title, description, languages, price_type, price, city, online]
const SERVICES = [
    ['marko', 'it', 'Python and Java lessons for first years', 'I explain the course material until it clicks: loops, OOP, data structures. I can also review your code before you hand it in (I won’t write it for you).', ['mk', 'en', 'sr'], 'hourly', 15, 'Koper', true],
    ['marko', 'repairs', 'Laptop cleaning and new SSD', 'Your laptop is slow or loud? I clean it, change the thermal paste and put in an SSD if you want one.', ['mk', 'en'], 'fixed', 25, 'Koper', false],
    ['elena', 'translation', 'Macedonian ↔ English ↔ Slovenian translation', 'Emails, letters, rental contracts you want to understand. Not certified: for official documents you need a court interpreter.', ['mk', 'en', 'sl'], 'per_page', 8, null, true],
    ['luka', 'tutoring', 'Maths tutoring: Analysis I and Linear Algebra', 'FAMNIT maths student, top marks in both. We go through old exams together.', ['sl', 'en', 'it'], 'hourly', 14, 'Koper', true],
    ['luka', 'repairs', 'Bike check and small repairs', 'Brakes, gears, flat tyres. Bring it to Semedela, usually ready the same day.', ['sl', 'en', 'it'], 'fixed', 10, 'Koper', false],
    ['amina', 'other', 'Home-cooked meal prep for the week', 'Five lunches in boxes, Bosnian and Mediterranean food. Vegetarian on request.', ['bs', 'en'], 'fixed', 30, 'Izola', false],
    ['giulia', 'tutoring', 'Italian conversation practice', 'Relaxed conversation over coffee, from A1 up. Good before an Erasmus in Italy.', ['it', 'en', 'sl'], 'hourly', 12, 'Piran', true],
    ['oleh', 'creative', 'Portraits and photos for your CV', 'A short shoot outside or at home, 10 edited photos within two days.', ['uk', 'en'], 'fixed', 35, 'Koper', false],
    ['oleh', 'creative', 'Presentation design for your group project', 'Clean slides from your content. You write it, I make it look good.', ['uk', 'en', 'ru'], 'ask', null, null, true],
    ['priya', 'paperwork', 'I come with you to the upravna enota', 'I did my residence permit last year. I help you prepare the papers and come along so you’re not alone.', ['hi', 'en'], 'free', null, 'Koper', false],
    ['nikola', 'moving', 'Van and two hands for your move', 'Moving within Ljubljana. I bring the van and help carry. Weekends too.', ['sr', 'en', 'hr'], 'hourly', 20, 'Ljubljana', false],
    ['sara', 'tutoring', 'Slovenian for beginners', 'Learn the words you need for the shop, the bus and the landlord. Lessons online or in a café.', ['sl', 'en'], 'hourly', 10, 'Maribor', true],
    ['tolmac', 'certified_translation', 'Certified translation of documents', 'Diplomas, birth certificates, police records. Court interpreter for Macedonian, Serbian and English. Ready in 3 working days.', ['sl', 'mk', 'sr', 'en'], 'per_page', 30, 'Koper', true],
    ['selitve', 'moving', 'Student move, van with two movers', 'Fixed price for a room move on the coast, up to 2 hours. Boxes on request.', ['sl', 'en', 'hr'], 'fixed', 90, 'Koper', false],
    ['selitve', 'moving', 'Moving between cities', 'Koper ↔ Ljubljana ↔ Maribor. Share the van with another student and split the price.', ['sl', 'en'], 'ask', null, 'Koper', false],
    ['ucitelj', 'tutoring', 'Slovenian course A1–B2 (small group)', 'Twice a week for 8 weeks, max 6 people. Prepares you for the state exam.', ['sl', 'en', 'de'], 'fixed', 160, 'Ljubljana', true],
    ['cakalnica', 'creative', 'Passport and document photos', 'Biometric photos in 15 minutes.', ['sl', 'en'], 'fixed', 12, 'Ljubljana', false],
    ['admin', 'paperwork', 'Help with your residence permit, start to finish', 'We check your documents before you go, book the appointment with you and answer every question by message. Our own service.', ['sl', 'en', 'mk'], 'free', null, 'Koper', true],
    ['admin', 'moving', 'Arrival day pickup from the bus or train station', 'First day in Koper? Someone from the team meets you and shows you to your place.', ['sl', 'en'], 'free', null, 'Koper', false],
    ['admin', 'other', 'Welcome pack: SIM, bus card and map', 'Everything for your first week in one bag, ready when you arrive.', ['sl', 'en'], 'fixed', 15, 'Koper', false],
];
// services still waiting for review, so the Editor has something to look at
const PENDING_SERVICES = new Set([16]);

// ---------- cost of living (every city) ----------

const COSTS = [
    ['rent', 'room', 220, 280, 360, 'Own room in a shared flat', 'Lastna soba v skupnem stanovanju'],
    ['rent', 'shared_room', 150, 190, 240, 'Shared room', 'Deljena soba'],
    ['rent', 'studio', 380, 470, 600, 'Studio or flat', 'Garsonjera ali stanovanje'],
    ['rent', 'dorm', 110, 140, 180, 'Student dorm', 'Študentski dom'],
    ['food', 'boni', 90, 120, 160, 'Boni most days', 'Večinoma boni'],
    ['food', 'mixed', 130, 170, 220, 'Boni and cooking', 'Boni in kuhanje'],
    ['food', 'cook', 160, 210, 280, 'Mostly cooking', 'Večinoma kuham'],
    ['transport', 'walk', 0, 5, 15, 'Walk or bike', 'Peš ali s kolesom'],
    ['transport', 'bus', 15, 20, 30, 'City bus', 'Mestni avtobus'],
    ['transport', 'train_home', 40, 60, 90, 'Bus plus a trip home each month', 'Avtobus in pot domov enkrat na mesec'],
    ['phone', 'basic', 8, 12, 20, 'A phone plan', 'Mobilni paket'],
    ['extras', 'gym', 20, 30, 45, 'Gym or sport', 'Fitnes ali šport'],
    ['extras', 'going_out', 30, 60, 120, 'Going out', 'Izhodi'],
    ['extras', 'trips', 20, 50, 100, 'Trips', 'Izleti'],
];
// Koper's own numbers: a city only shows up in the calculator once it has
// housing listings or its own numbers, and Koper has no listings locally.
const COSTS_KOPER = [
    ['rent', 'room', 240, 300, 380, 'Own room in a shared flat', 'Lastna soba v skupnem stanovanju'],
    ['rent', 'dorm', 100, 130, 170, 'Student dorm', 'Študentski dom'],
    ['transport', 'bus', 0, 0, 10, 'City bus (free in Koper)', 'Mestni avtobus (v Kopru brezplačen)'],
];

// ---------- conversations ----------

// Marko's inbox: [person, about (the start of an item's or service's title), messages].
// "me" = Marko. Messages without an answer from Marko at the end are unread when `unread` is set.
const CHATS = [
    ['ana', 'IKEA desk', [['me', 'Hi Ana! Is the desk still available?'], ['ana', 'Hey Marko, yes it is 🙂'], ['me', 'Great. Does it come apart? I only have a small car.'], ['ana', 'The legs come off, takes five minutes. I can lend you the tool.'], ['me', 'Perfect. Would Saturday around 11 work?'], ['ana', 'Saturday at 11 is good. I’ll send you the exact entrance in the morning.']], true],
    ['luka', 'City bike', [['me', 'Hi, can I try the bike before I buy it?'], ['luka', 'Sure, come by Semedela after 5 any day.'], ['me', 'Tomorrow at 17:30?'], ['luka', 'Deal.'], ['me', 'See you then!']]],
    ['elena', 'Slovenian for beginners', [['me', 'Is the workbook already filled in?'], ['elena', 'Only the first two units, in pencil.'], ['elena', 'I can erase them for you if you want.']], true],
    ['amina', 'Rice cooker', [['me', 'Hello! I’d take the rice cooker.'], ['amina', 'Super, it’s in Izola. Do you want me to bring it to Koper on Thursday?'], ['me', 'That would be amazing, thank you.']]],
    ['oleh', 'Monitor 24', [['oleh', 'Hi, I saw your ThinkPad. Would you swap it for the monitor plus some money?'], ['me', 'Maybe, how much were you thinking?'], ['oleh', '200 € and the monitor.']], true],
    ['priya', 'Acoustic guitar', [['me', 'Is the guitar good for a beginner?'], ['priya', 'Yes, I learned on it. The strings are soft.']]],
    ['nikola', 'Van and two hands', [['me', 'Hi Nikola, do you also drive Koper to Ljubljana?'], ['nikola', 'I do. Weekends are easier for me.'], ['me', 'It’s one bed, a desk and six boxes.'], ['nikola', 'That’s about three hours with loading, so 60 €.']]],
    ['sara', 'Slovenian for beginners', [['me', 'Do you teach online in the evenings?'], ['sara', 'Yes, Mondays and Wednesdays after 18:00.']]],
    ['giulia', 'Bookshelf', [['giulia', 'Ciao! Did you still want the bookshelf? I leave at the end of the month.'], ['me', 'Yes! Can I pick it up on Friday?'], ['giulia', 'Friday is perfect.']]],
    ['tolmac', 'Certified translation', [['me', 'Good afternoon, I need my birth certificate translated from Macedonian.'], ['tolmac', 'Good afternoon. One page is 30 €, ready in three working days. You can send a scan first.'], ['me', 'Thank you, I’ll send it today.']]],
    ['selitve', 'Student move', [['me', 'Is the price the same on a Sunday?'], ['selitve', 'Yes, students pay the weekday price on any day.']]],
    ['ucitelj', 'Slovenian course', [['me', 'When does the next group start?'], ['ucitelj', 'On 12 January. There are two places left.']]],
];
const MARKO_LIKES = ['Canon EOS', 'Raspberry Pi', 'Office chair', 'Yoga mat', 'Small fridge', 'Standing mirror'];

async function seedChats() {
    const people = await prisma.user.findMany({ where: { email: { startsWith: 'demo-' } }, select: { id: true, email: true } });
    const idOf = (key) => people.find((p) => p.email.startsWith(`demo-${key}@`))?.id;
    const me = idOf('marko');
    if (!me) throw new Error('Run the script without --chats first: there are no demo accounts yet.');
    const demoIds = people.map((p) => p.id);
    // only conversations between two demo accounts: yours stay
    await prisma.chat.deleteMany({ where: { user1_id: { in: demoIds }, user2_id: { in: demoIds } } });

    for (const [i, [key, about, messages, unread]] of CHATS.entries()) {
        const other = idOf(key);
        const start = { startsWith: about };
        const item = await prisma.listingItem.findFirst({ where: { owner_id: other, title: start } });
        const service = item ? null : await prisma.serviceOffer.findFirst({ where: { owner_id: other, title: start } });
        const last = Date.now() - (i === 0 ? 8 * 60 * 1000 : i * 17 * 60 * 60 * 1000);
        const lastMine = messages.map(([from]) => from).lastIndexOf('me');
        await prisma.chat.create({ data: {
            user1_id: me, user2_id: other, date: new Date(last - messages.length * 25 * 60 * 1000),
            messages: { create: messages.map(([from, content], n) => {
                const sent_at = new Date(last - (messages.length - 1 - n) * 25 * 60 * 1000);
                return {
                    sender_id: from === 'me' ? me : other, receiver_id: from === 'me' ? other : me, content, sent_at,
                    read_at: unread && n > lastMine ? null : sent_at,
                };
            }) },
            ...(item || service ? { topics: { create: { started_by: me, ...(item ? { market_item_id: item.id } : { service_offer_id: service.id }) } } } : {}),
        } });
    }

    const liked = await prisma.listingItem.findMany({ where: { owner_id: { in: demoIds }, OR: MARKO_LIKES.map((title) => ({ title: { startsWith: title } })) } });
    await prisma.savedItem.createMany({ data: liked.map((item) => ({ user_id: me, item_id: item.id })), skipDuplicates: true });
    console.log(`Wrote ${CHATS.length} demo conversations for Marko and ${liked.length} liked items.`);
}

// ---------- run ----------

async function removeDemo() {
    const users = await prisma.user.deleteMany({ where: { email: { startsWith: 'demo-' } } });
    const costs = await prisma.costItem.deleteMany({ where: { source_title: { startsWith: 'DEMO' } } });
    return { users: users.count, costs: costs.count };
}

async function main() {
    if (process.argv.includes('--chats')) return seedChats();
    const removed = await removeDemo();
    if (process.argv.includes('--remove')) {
        console.log(`Removed ${removed.users} demo accounts (with their items and services) and ${removed.costs} demo cost numbers.`);
        return;
    }

    const hashedpassword = await bcrypt.hash(DEMO_PASSWORD, 10);
    const ids = {};

    ids.admin = (await prisma.user.create({ data: {
        fullname: 'Sidro team', email: 'demo-admin@demo.test', hashedpassword, role: 'admin', email_verified: true,
    } })).id;

    for (const [i, s] of STUDENTS.entries()) {
        const user = await prisma.user.create({ data: {
            fullname: s.fullname,
            email: `demo-${s.key}@student.upr.si`,
            hashedpassword,
            role: 'student',
            email_verified: true,
            bio: s.bio,
            profile_picture: `https://i.pravatar.cc/300?u=sidro-demo-${s.key}`,
            created_at: daysAgo(40 + i * 3),
            studentProfile: { create: {
                university: 'Univerza na Primorskem',
                faculty: s.faculty,
                study_programme: s.programme,
                study_level: i % 3 === 2 ? 'master' : 'bachelor',
                study_year: (i % 3) + 1,
                student_type: s.country === 'IT' ? 'exchange' : 'regular',
                home_country: s.country,
                home_city: s.city,
                languages: s.langs,
            } },
        } });
        ids[s.key] = user.id;
    }

    for (const m of MEMBERS) {
        const user = await prisma.user.create({ data: {
            fullname: m.fullname, email: m.email, hashedpassword, role: 'member', email_verified: true,
            providerProfile: { create: { ...m.profile, reviewed_at: m.profile.status === 'approved' ? daysAgo(5) : null } },
        } });
        ids[m.key] = user.id;
    }

    for (const [i, [owner, title, category, condition, price, city, pickup_area, description]] of ITEMS.entries()) {
        const url = photo(`item-${i}`);
        const sold = SOLD.has(i);
        await prisma.listingItem.create({ data: {
            owner_id: ids[owner], title, description, category, condition, price, city, pickup_area,
            contact_preference: pick(['message', 'message_then_meet', 'message'], i),
            photo: url,
            photos: { create: [{ url, position: 0 }, { url: photo(`item-${i}-b`), position: 1 }] },
            date: daysAgo((i * 7) % 24 + i / 10),
            status: sold ? 'sold' : 'available',
            sold_at: sold ? daysAgo(1) : null,
            ...pointIn(city, i),
        } });
    }

    for (const [i, [owner, category, title, description, languages, price_type, price, city, online]] of SERVICES.entries()) {
        await prisma.serviceOffer.create({ data: {
            owner_id: ids[owner], category, title, description, languages, price_type, price, city, online,
            status: PENDING_SERVICES.has(i) ? 'pending_review' : 'active',
            badge: category === 'certified_translation' ? 'court_interpreter' : null,
            reviewed_at: PENDING_SERVICES.has(i) ? null : daysAgo(2),
            created_at: daysAgo((i * 5) % 20 + 1),
        } });
    }

    const costRows = [...COSTS.map((c) => [null, ...c]), ...COSTS_KOPER.map((c) => ['Koper', ...c])];
    for (const [city, category, option, low, typical, high, en, sl] of costRows) {
        const existing = await prisma.costItem.findFirst({ where: { city, category, option } });
        if (existing) continue; // a real number is already there: keep it
        await prisma.costItem.create({ data: {
            city, category, option, low, typical, high, label: { en, sl },
            source_title: 'DEMO number, replace with a real source',
            source_url: 'https://example.com/demo',
            last_checked: new Date(),
        } });
    }

    // One student halfway through the checklist, so the Settle In start page
    // shows progress: arrived 10 days ago from North Macedonia, private flat.
    const marko = ids.marko;
    await prisma.settleProfile.create({ data: {
        user_id: marko, passport_country: 'MK', city: 'Koper', university: 'Univerza na Primorskem',
        accommodation: 'private', arrival_date: daysAgo(10), permit_date: daysAgo(3),
    } });
    const done = await prisma.guide.findMany({ where: { slug: { in: ['proof-of-money', 'residence-permit', 'health-insurance-north-macedonia', 'find-a-room'] } } });
    for (const [i, g] of done.entries()) {
        await prisma.checklistItem.create({ data: { user_id: marko, guide_id: g.id, status: 'done', done_at: daysAgo(30 - i * 6) } });
    }

    await seedChats();

    console.log(`Added ${STUDENTS.length} students, ${MEMBERS.length} members and a demo admin, ${ITEMS.length} marketplace items, ${SERVICES.length} services and the demo cost numbers.`);
    console.log('Demo logins: demo-<name>@student.upr.si (e.g. demo-marko, who has a half-done checklist), demo-admin@demo.test. Password: see DEMO_PASSWORD in this script.');
}

main()
    .catch((err) => { console.error(err.message || err); process.exitCode = 1; })
    .finally(() => prisma.$disconnect());
