// Writes data/added_2026-12-21.json: India questions for every round, plus the Emoji Quiz set (India + global).
import { writeFileSync } from 'node:fs';
const out = [];
const mc = (roundType, difficulty, region, category, question, correct, wrong, funFact, extra = {}) =>
  out.push({ roundType, difficulty, region, category, question, options: [correct, ...wrong], correctAnswer: correct, funFact, format: 'mc', ...extra });
const tf = (difficulty, region, category, question, isFact, funFact) =>
  out.push({ roundType: 'factfiction', format: 'tf', difficulty, region, category, question, options: ['Fact', 'Fiction'], correctAnswer: isFact ? 'Fact' : 'Fiction', funFact });
const emo = (difficulty, region, kind, emoji, correct, wrong, funFact) =>
  mc('decode', difficulty, region, 'Emoji: ' + kind, `Decode the emojis (${kind})`, correct, wrong, funFact, { emoji });
const jum = (difficulty, word, letters, wrong, funFact) =>
  mc('rapid', difficulty, 'india', 'Jumble Mumble', 'Unscramble the letters', word, wrong, funFact, { letters });

/* ---------------- Funny Trivia & Weird Facts: India ---------------- */
const W = (d, c, q, a, w, f) => mc('weird', d, 'india', c, q, a, w, f);
W('moderate', 'India GK', "What is India's national aquatic animal?", 'The Ganges river dolphin', ['The blue whale', 'The olive ridley turtle', 'The mahseer fish'], 'It was declared in 2009. The dolphin is almost blind and finds its way by echolocation.');
W('easy', 'India GK', 'Which is the largest Indian state by area?', 'Rajasthan', ['Madhya Pradesh', 'Maharashtra', 'Uttar Pradesh'], 'Rajasthan covers about a tenth of India, and much of it is the Thar Desert.');
W('easy', 'Weird India', 'Mawsynram in Meghalaya is famous for being…', 'One of the wettest places on Earth', ['The coldest town in India', "India's highest village", 'Home to the most tigers'], 'It gets over 11 metres of rain in a typical year. Umbrella sellers do very well.');
W('hard', 'Weird India', 'What fills the Lonar crater in Maharashtra?', 'A lake made by a meteorite impact', ['A dormant volcano', 'A dam reservoir', 'A salt mine'], 'A meteorite smashed into volcanic rock here. The lake it left is both salty and alkaline.');
W('hard', 'Weird India', 'Which village in Meghalaya is often called the cleanest village in Asia?', 'Mawlynnong', ['Khonoma', 'Malana', 'Hiware Bazar'], 'A travel magazine gave it the title in 2003. Villagers use bamboo dustbins and plastic is banned.');
W('moderate', 'Weird India', 'What is unusual about homes in Shani Shingnapur, Maharashtra?', 'Traditionally, they have no front doors', ['They are all painted blue', 'Nobody owns a phone', 'Cars are banned in the village'], 'Locals trust Lord Shani to keep thieves away. A bank opened a branch there without locks in 2011.');
W('moderate', 'India GK', 'Which Indian state has the longest coastline?', 'Gujarat', ['Tamil Nadu', 'Andhra Pradesh', 'Maharashtra'], 'Gujarat has the longest coastline of any Indian state, from the Rann of Kutch to the Gulf of Khambhat.');
W('hard', 'Weird India', 'Which Indian railway station has one of the longest platforms in the world?', 'Hubballi Junction', ['Gorakhpur', 'Kollam Junction', 'Kharagpur'], 'Its platform stretches about 1.5 km. Gorakhpur held the record before it.');
W('moderate', 'Weird India', "What are Meghalaya's famous living bridges made of?", 'Trained roots of rubber fig trees', ['Bamboo poles', 'Steel cables', 'Carved stone'], 'Villagers guide the roots across rivers for decades. Some bridges are over a century old and still growing.');
W('easy', 'India GK', 'Which spice gives Kashmiri dishes their golden colour and is one of the costliest by weight?', 'Saffron', ['Turmeric', 'Cardamom', 'Clove'], 'Each saffron flower gives just three tiny red threads, all picked by hand.');
W('moderate', 'Desi Origins', 'Chess grew out of which ancient Indian game?', 'Chaturanga', ['Pachisi', 'Kabaddi', 'Gilli-danda'], 'Chaturanga had four "arms" of the army: infantry, cavalry, elephants and chariots.');
W('easy', 'Desi Origins', 'The board game Ludo comes from which Indian game?', 'Pachisi', ['Chaturanga', 'Pallanguzhi', 'Carrom'], 'Legend says Emperor Akbar played Pachisi on a giant courtyard board using people as the pieces.');
W('moderate', 'Desi Origins', 'Snakes and Ladders began as which Indian game?', 'Moksha Patam', ['Pachisi', 'Chaturanga', 'Kho-kho'], 'Ladders stood for virtues and snakes for vices. Landing on greed sent you sliding down.');
W('moderate', 'India GK', 'Which Indian mathematician made 1729, the "taxicab number", famous?', 'Srinivasa Ramanujan', ['Aryabhata', 'C. R. Rao', 'Shakuntala Devi'], '1729 is the smallest number you can write as the sum of two cubes in two different ways.');
W('easy', 'India GK', 'Shakuntala Devi was famously known as…', 'The Human Computer', ['The Iron Lady', 'The Flying Sikh', 'The Little Master'], 'In 1980 she multiplied two 13-digit numbers in her head in 28 seconds.');
W('easy', 'India GK', 'Which city is known as the Pink City of India?', 'Jaipur', ['Udaipur', 'Jodhpur', 'Bikaner'], 'It was painted pink in 1876 to welcome the Prince of Wales.');
W('moderate', 'India GK', 'How many languages are listed in the Eighth Schedule of the Indian Constitution?', '22', ['14', '18', '28'], 'The list started with 14 in 1950 and has grown over the years.');
W('hard', 'India GK', 'Which was the first Indian state formed on linguistic lines, in 1953?', 'Andhra State', ['Kerala', 'Gujarat', 'Punjab'], 'It came after Potti Sriramulu\'s fast for a Telugu-speaking state.');
W('hard', 'Weird India', 'What is unusual about the Great Banyan tree near Kolkata?', 'Its main trunk was removed in 1925, yet the tree lives on', ['It flowers only once every 12 years', 'It was planted by Emperor Ashoka', 'It grows upside down'], 'Thousands of aerial roots hold it up. From a distance it looks like a small forest.');
W('moderate', 'Weird India', 'How often do the neelakurinji flowers of the Western Ghats bloom?', 'Once every 12 years', ['Every year', 'Every 5 years', 'Every 50 years'], 'When they bloom, the hills around Munnar turn blue. The last big bloom was in 2018.');
W('moderate', 'India GK', 'Which is known as the highest battlefield in the world?', 'Siachen Glacier', ['Kargil', 'Galwan Valley', 'Doklam'], 'Soldiers serve there at well over 5,000 metres above sea level.');
W('easy', 'India GK', 'Indian Standard Time is how far ahead of UTC?', '5 hours 30 minutes', ['5 hours', '6 hours', '4 hours 30 minutes'], 'IST is set from a line passing near Mirzapur in Uttar Pradesh.');
W('hard', 'Weird India', 'Where does India see its first sunrise?', 'Dong, Arunachal Pradesh', ['Kanyakumari', 'Puri', 'Tawang'], 'In summer the sun rises in Dong around 4 am, while most of India is fast asleep.');
W('moderate', 'India GK', "India's first satellite, launched in 1975, was named after which astronomer?", 'Aryabhata', ['Bhaskara', 'Varahamihira', 'Brahmagupta'], 'It went up on a Soviet rocket. Its picture later appeared on the ₹2 note.');
W('easy', 'India GK', 'In 2023, Chandrayaan-3 became the first mission to land near which part of the Moon?', 'The south pole region', ['The far side', 'The equator', 'The north pole'], 'India now celebrates 23 August, the landing day, as National Space Day.');
W('easy', 'India GK', 'Which Indian state calls itself "God\'s Own Country"?', 'Kerala', ['Goa', 'Himachal Pradesh', 'Sikkim'], 'The slogan came from a 1980s tourism campaign and stuck.');
W('hard', 'India GK', 'Which animal was declared India\'s national heritage animal in 2010?', 'The elephant', ['The tiger', 'The Asiatic lion', 'The peacock'], 'The tiger is the national animal. The elephant got its own title to boost its protection.');
W('hard', 'Weird India', 'What is the name of the Indian Railways mascot, a lantern-carrying elephant guard?', 'Bholu', ['Appu', 'Shera', 'Chintu'], 'Bholu was created for 150 years of Indian Railways in 2003. Appu was the 1982 Asian Games mascot.');
W('moderate', 'India GK', 'How many states does India have?', '28', ['29', '26', '30'], 'There are also 8 union territories.');
W('easy', 'Desi Origins', 'Which number system idea did India give the world?', 'Zero as a number', ['Roman numerals', 'Negative fractions only', 'The abacus'], 'Brahmagupta wrote rules for calculating with zero back in 628 CE.');

/* ---------------- Pop-Culture Decode: India (text) ---------------- */
const P = (d, c, q, a, w, f) => mc('decode', d, 'india', c, q, a, w, f);
P('easy', 'Desi Pop Culture', '"Naatu Naatu", which won the Oscar for Best Original Song in 2023, is from which film?', 'RRR', ['Baahubali 2', 'Pushpa', 'KGF: Chapter 2'], 'The song was shot in front of the presidential palace in Kyiv, Ukraine.');
P('moderate', 'Desi Pop Culture', 'Which Indian short documentary won an Oscar in 2023?', 'The Elephant Whisperers', ['All That Breathes', 'Writing with Fire', 'Smile Pinki'], 'It follows a couple in Tamil Nadu raising an orphaned baby elephant called Raghu.');
P('easy', 'Desi Pop Culture', 'In the film Sholay, who asks "Kitne aadmi the?"', 'Gabbar Singh', ['Mogambo', 'Shakaal', 'Kancha Cheena'], 'Amjad Khan played Gabbar. The line is one of the most quoted in Hindi cinema.');
P('easy', 'Desi Pop Culture', '"Mogambo khush hua!" is from which film?', 'Mr. India', ['Shaan', 'Karma', 'Tezaab'], 'Amrish Puri played Mogambo, one of Bollywood\'s most loved villains.');
P('easy', 'Cricket', 'Which Indian cricketer is nicknamed "Captain Cool"?', 'MS Dhoni', ['Rahul Dravid', 'Virat Kohli', 'Sourav Ganguly'], 'Dravid is "The Wall" and Ganguly is "Dada". Dhoni stayed calm even in last-ball finishes.');
P('moderate', 'Sports', 'Who was the first Indian to win an individual Olympic gold medal?', 'Abhinav Bindra', ['Neeraj Chopra', 'Leander Paes', 'Milkha Singh'], 'He won the 10 m air rifle at the 2008 Beijing Olympics.');
P('easy', 'Sports', 'Neeraj Chopra won Olympic gold at Tokyo 2020 in which event?', 'Javelin throw', ['Shot put', 'Long jump', 'Discus throw'], "It was India's first Olympic gold in track and field.");
P('moderate', 'Cricket', 'Which Indian bowler took all 10 wickets in a Test innings in 1999?', 'Anil Kumble', ['Harbhajan Singh', 'Kapil Dev', 'R. Ashwin'], 'He did it against Pakistan in Delhi. Only one other bowler had done it before.');
P('easy', 'Cricket', 'In which year did India first win the Cricket World Cup?', '1983', ['2011', '1987', '1975'], "Kapil Dev's team beat the mighty West Indies at Lord's.");
P('easy', 'Desi Pop Culture', '"Why did Kattappa kill Baahubali?" was the cliffhanger of which film?', 'Baahubali: The Beginning', ['Magadheera', 'Eega', 'Bajirao Mastani'], 'Fans waited two whole years for the answer in the sequel.');
P('easy', 'Desi Pop Culture', 'Kaleen Bhaiya is a character in which web series?', 'Mirzapur', ['Sacred Games', 'Panchayat', 'Paatal Lok'], 'Pankaj Tripathi plays him. The carpet business is just a front.');
P('moderate', 'Desi Pop Culture', 'In the web series Panchayat, Abhishek becomes the secretary of which village?', 'Phulera', ['Mirzapur', 'Malgudi', 'Champaner'], 'An engineering graduate stuck in a village office: the most relatable struggle on Indian streaming.');
P('moderate', 'Desi Pop Culture', 'Who wrote the stories of "Malgudi Days"?', 'R. K. Narayan', ['Ruskin Bond', 'Munshi Premchand', 'Vikram Seth'], 'Malgudi is a made-up South Indian town that feels completely real.');
P('easy', 'Desi Pop Culture', 'Which composer scored "Roja" and later won two Oscars for "Slumdog Millionaire"?', 'A. R. Rahman', ['Ilaiyaraaja', 'Pritam', 'Shankar Mahadevan'], 'Roja (1992) was his first film score, and it was an instant hit.');
P('moderate', 'Desi Pop Culture', 'Chhota Bheem lives in which kingdom?', 'Dholakpur', ['Hastinapur', 'Mahishmati', 'Kalakeya'], 'Mahishmati is from Baahubali. Bheem gets his strength from laddoos.');
P('hard', 'Desi Pop Culture', 'At which Mumbai cinema did "Dilwale Dulhania Le Jayenge" run for over 20 years?', 'Maratha Mandir', ['Regal', 'Liberty', 'Gaiety'], 'It became one of the longest-running films in cinema history.');
P('moderate', 'Desi Ads', 'The cheeky girl in a polka-dot dress, on topical hoardings since 1966, is the mascot of which brand?', 'Amul', ['Parle-G', 'Nirma', 'Bisleri'], 'Her tagline: "Utterly Butterly Delicious".');
P('easy', 'Desi Ads', 'Finish the jingle: "Washing powder ___"', 'Nirma', ['Surf', 'Tide', 'Rin'], 'The girl in the white frock was named after the founder\'s daughter, Nirupama.');

/* ---------------- Fact or Fiction: India ---------------- */
tf('moderate', 'india', 'India MythBusters', 'Chess first took shape in ancient India.', true, 'It grew out of the Indian game chaturanga, around the 6th century, then spread through Persia.');
tf('easy', 'india', 'India MythBusters', 'Snakes and Ladders was invented in India.', true, 'It began as Moksha Patam, a game about good and bad deeds.');
tf('moderate', 'india', 'India MythBusters', "The full version of India's national anthem takes about 52 seconds to sing.", true, 'There is also a short version of about 20 seconds with the first and last lines.');
tf('easy', 'india', 'India MythBusters', 'Indian Railways is one of the largest employers in the world.', true, 'It has over a million employees, more than many countries have soldiers.');
tf('easy', 'india', 'India MythBusters', 'India officially uses more than one time zone.', false, 'All of India runs on IST, so the sun rises nearly two hours earlier in the north-east than in Gujarat.');
tf('moderate', 'india', 'Tech MythBusters', 'UPI payments were launched in India in 2016.', true, 'NPCI launched UPI in April 2016. It now handles billions of payments every month.');
tf('moderate', 'india', 'India MythBusters', "India's Mars mission Mangalyaan reached Mars orbit on its very first attempt.", true, 'In 2014 India became the first country to manage it on a maiden attempt.');
tf('moderate', 'india', 'India MythBusters', 'Mangalyaan cost more than the Hollywood film "Gravity".', false, 'The mission cost around $74 million, less than the film, which cost about $100 million.');
tf('hard', 'india', 'Word MythBusters', 'The English word "shampoo" comes from Hindi.', true, 'It comes from "champo", meaning to press or massage the head.');
tf('moderate', 'india', 'India MythBusters', 'Diamonds were first mined in India.', true, 'For centuries India was the only known source. The Koh-i-Noor came from the Golconda mines.');
tf('easy', 'india', 'India MythBusters', "India's national animal is the lion.", false, 'It is the Bengal tiger. The lion sits on the national emblem, though.');
tf('hard', 'india', 'India MythBusters', 'One of the highest cricket grounds in the world is in Chail, Himachal Pradesh.', true, 'It sits at about 2,400 metres. Fielders get a free mountain view.');
tf('moderate', 'india', 'India MythBusters', 'Hindi is the only official language of the Government of India.', false, 'English is also an official language of the central government.');
tf('hard', 'india', 'India MythBusters', 'Hockey is officially declared as India\'s national sport.', false, 'In 2012 the sports ministry said in an RTI reply that no sport has been declared the national sport.');
tf('easy', 'india', 'India MythBusters', 'The idea of zero as a number was developed in India.', true, 'Brahmagupta set out rules for zero in 628 CE.');
tf('moderate', 'india', 'India MythBusters', 'Sikkim was the first Indian state to become fully organic.', true, 'It was declared fully organic in 2016.');
tf('moderate', 'india', 'India MythBusters', "India's first metro rail opened in Delhi.", false, 'Kolkata Metro came first, in 1984. Delhi Metro opened in 2002.');
tf('easy', 'india', 'India MythBusters', "India's first passenger train ran between Bombay and Thane in 1853.", true, 'It covered about 34 km with 14 coaches and three engines.');
tf('moderate', 'india', 'India MythBusters', 'The Indian national flag is officially in the ratio 3:2.', true, 'Its width to height is 3 to 2, and the Ashoka Chakra has 24 spokes.');
tf('easy', 'india', 'India MythBusters', "India's national song is \"Jana Gana Mana\".", false, '"Jana Gana Mana" is the national anthem. The national song is "Vande Mataram".');
tf('moderate', 'india', 'India MythBusters', 'India is the largest producer of milk in the world.', true, 'Thank the White Revolution of the 1970s and Operation Flood.');
tf('hard', 'india', 'India MythBusters', 'Kolkata\'s Howrah Bridge was built without a single nut or bolt.', true, 'It is held together by rivets. It opened in 1943 and carries huge daily traffic.');
tf('moderate', 'india', 'India MythBusters', 'Mumbai\'s dabbawalas have been studied by business schools for their delivery accuracy.', true, 'They deliver lakhs of lunch boxes a day using a colour-and-number code, with very few mistakes.');

/* ---------------- Office Survival: India ---------------- */
const O = (d, c, q, a, w, f, region = 'india') => mc('office', d, region, c, q, a, w, f);
O('easy', 'Indian Office English', 'Your manager writes "Kindly do the needful". What do they want?', 'Do whatever is required', ['Take the day off', 'Forward it to everyone', 'Reply only if needed'], 'It\'s classic Indian office English, inherited from old British letters.');
O('easy', 'Indian Office English', 'In Indian office English, "Please revert by EOD" means…', 'Please reply by the end of the day', ['Undo your changes', 'Go back to the old version', 'Leave early today'], 'Elsewhere "revert" means to go back. In Indian offices it usually means "reply".');
O('easy', 'Indian Office English', 'What does it mean to "prepone" a meeting?', 'Move it earlier', ['Cancel it', 'Make it longer', 'Move it online'], 'This Indian English word is now in major English dictionaries.');
O('moderate', 'Payroll Basics', 'Which form shows the tax deducted from your salary by your employer in India?', 'Form 16', ['Form 26AS', 'Form 15G', 'ITR-1'], 'Form 16 is the TDS certificate from your employer. Keep it handy at tax time.');
O('easy', 'Payroll Basics', 'On an Indian payslip, what does "PF" usually stand for?', 'Provident Fund', ['Paid Fringe', 'Performance Fee', 'Pending File'], 'Your employer also adds a matching contribution to it every month.');
O('moderate', 'Payroll Basics', 'Which body manages the Employees\' Provident Fund in India?', 'EPFO', ['SEBI', 'NABARD', 'IRDAI'], 'You can check your PF balance online with your UAN number.');
O('easy', 'Office Life', "Which city's dabbawalas deliver home-cooked lunches to offices?", 'Mumbai', ['Kolkata', 'Pune', 'Chennai'], 'Many dabbawalas cannot read, so the boxes carry a code of colours and symbols.');
O('easy', 'Indian Office English', 'In many Indian offices, "tiffin" means…', 'A packed lunch', ['A short meeting', 'A tea break', 'A tiny office'], 'And the best tiffin in the team always gets shared, whether you like it or not.');
O('easy', 'Indian Office English', 'A colleague is "out of station". Where are they?', 'Away from their home city', ['Stuck at a railway station', 'Off the company network', 'On sick leave'], 'Another Indian English classic, born in the days of railway travel.');
O('easy', 'Office Survival', 'Your boss asks for a "small favour" at 6:55 pm on a Friday. Most professional reply?', 'Ask about the deadline and agree a realistic time', ['Pretend your laptop is updating', 'Say yes and quietly cry', 'Reply on Monday'], 'Clarifying the deadline often turns "tonight" into "Monday morning".', 'global');
O('easy', 'Business India', 'Which Indian IT company was founded in 1981 by N. R. Narayana Murthy and six others?', 'Infosys', ['TCS', 'Wipro', 'HCLTech'], 'They started it with about ₹10,000, borrowed partly from Sudha Murty.');
O('moderate', 'Business India', 'Which was the first Indian company to reach a $100 billion market value, in 2018?', 'TCS', ['Reliance Industries', 'Infosys', 'HDFC Bank'], 'Tata Consultancy Services hit the mark in April 2018.');
O('moderate', 'Business India', 'In which year did Jamsetji Tata start the business that grew into the Tata Group?', '1868', ['1901', '1947', '1835'], 'It began as a trading company in Bombay.');
O('easy', 'Office Survival', 'Team chai break has turned into a 30-minute cricket debate before a deadline. Best move?', 'Suggest finishing the debate at lunch and get back to work', ['Start a second debate on football', 'Order more chai for everyone', 'Book a meeting room for the debate'], 'Cricket debates in India never actually end, so scheduling them is the only option.');

/* ---------------- Brain Teasers: India ---------------- */
const B = (d, c, q, a, w, f, region = 'india') => mc('brain', d, region, c, q, a, w, f);
B('easy', 'Lateral Thinking', "Raju's mother has three children: Eeny, Meeny and…?", 'Raju', ['Miny', 'Moe', 'Ronny'], 'The answer was in the question. Read slowly!');
B('moderate', 'Logic Puzzles', 'A batter scores 50, 70 and 90 in three innings. What must he score in the fourth to average 80?', '110', ['100', '90', '120'], 'An average of 80 over 4 innings needs 320 runs. 320 − 210 = 110.');
B('easy', 'Logic Puzzles', 'A chaiwala sells 3 cups for ₹20. How much do 12 cups cost?', '₹80', ['₹60', '₹72', '₹100'], '12 cups is 4 lots of 3 cups, so 4 × ₹20 = ₹80.');
B('hard', 'Logic Puzzles', 'A batter hits only fours and sixes: 10 boundaries for 50 runs. How many were sixes?', '5', ['4', '6', '3'], 'Ten fours would make 40. Each six adds 2 more, so 5 sixes make up the extra 10.');
B('moderate', 'Logic Puzzles', 'What comes next: 1, 1, 2, 3, 5, 8, …? (Indian poets described this pattern centuries ago)', '13', ['11', '12', '16'], 'Each number is the sum of the two before. Indian scholars like Virahanka wrote about it long before Fibonacci.');
B('hard', 'Logic Puzzles', 'How many squares of all sizes are there on an 8×8 chessboard?', '204', ['64', '128', '196'], '64 + 49 + 36 + 25 + 16 + 9 + 4 + 1 = 204.', 'global');
B('hard', 'Logic Puzzles', 'A 200 m Mumbai local train passes a lamp post in 10 seconds. What is its speed?', '72 km/h', ['60 km/h', '20 km/h', '36 km/h'], '200 m in 10 s is 20 m/s, and 20 × 3.6 = 72 km/h.');
B('moderate', 'Lateral Thinking', 'Arjun turned 32 in 2024 but has had only 8 birthdays on his actual birth date. How?', 'He was born on 29 February', ['He lives near the date line', 'He skipped some years', 'He was born at midnight'], 'Born in 1992, he gets a true birthday only in leap years: 8 by 2024.');
B('easy', 'Lateral Thinking', 'Which word becomes shorter when you add two letters to it?', 'Short', ['Long', 'Small', 'Brief'], 'Add "er" and you get "shorter". Language is a trickster.', 'global');
B('moderate', 'Logic Puzzles', 'If 5 tailors stitch 5 kurtas in 5 days, how long do 10 tailors take to stitch 10 kurtas?', '5 days', ['10 days', '2 days', '1 day'], 'Each tailor makes one kurta in 5 days, so double the tailors makes double the kurtas in the same time.');

/* ---------------- Rapid Fire: India ---------------- */
jum('moderate', 'KABADDI', 'BIDKADA', ['KABADDY', 'BADKIDA', 'DABBIKA'], 'Kabaddi is so popular now that its league gets crores of TV viewers.');
jum('easy', 'CRICKET', 'TRICKEC', ['RICKETC', 'TICKERC', 'CRICKER'], 'In India, cricket is less a sport and more a second religion.');
jum('easy', 'DIWALI', 'WAIDIL', ['DIWLAI', 'WADILI', 'LIWADI'], 'The festival of lights. Also the festival of eating too many sweets.');
jum('moderate', 'RANGOLI', 'GOLINRA', ['RONGALI', 'LANGORI', 'GORLINA'], 'Rangoli is made with coloured powder, rice or flower petals at the doorstep.');
jum('easy', 'MASALA', 'LAMSAA', ['SAMALA', 'MALASA', 'AMASLA'], 'Every Indian kitchen has a masala dabba with its own secret mix.');
jum('easy', 'PAKORA', 'RAKOPA', ['KORAPA', 'PORAKA', 'APKORA'], 'Rain + chai + pakora is the official monsoon combo.');
jum('hard', 'BOLLYWOOD', 'WOODYLLOB', ['BOWLYLOOD', 'DOLLYWOOB', 'BLOWYOLDO'], 'India makes more films a year than any other country.');
jum('moderate', 'KOLKATA', 'AKKLOTA', ['KOKLATA', 'TALKOKA', 'KALKOTA'], 'The City of Joy, and home to the famous rasgulla debates.');
jum('moderate', 'CHUTNEY', 'TUNCHEY', ['CHUNTEY', 'NUTCHEY', 'CHETNUY'], 'From mint to tamarind, chutney makes every snack better.');
jum('hard', 'JUGAAD', 'DAAGJU', ['GUJAAD', 'JAGUAD', 'DUGAJA'], 'Jugaad: the Indian art of a clever quick fix. Now even business books use the word.');
const R = (d, c, q, a, w, f) => mc('rapid', d, 'india', c, q, a, w, f);
R('easy', 'Quick India GK', 'What is the capital of Kerala?', 'Thiruvananthapuram', ['Kochi', 'Kozhikode', 'Thrissur'], 'Its name means "city of Lord Anantha", the serpent of Vishnu.');
R('hard', 'Quick India GK', 'Which river is called the "Sorrow of Bihar"?', 'Kosi', ['Ganga', 'Son', 'Gandak'], 'It often changes course and floods huge areas.');
R('easy', 'Quick India GK', "What is India's national fruit?", 'Mango', ['Banana', 'Jackfruit', 'Guava'], 'India grows more mangoes than any other country, with over a thousand varieties.');
R('moderate', 'Quick India GK', 'How many players from each side are on the court in kabaddi?', '7', ['5', '9', '11'], 'And the raider has to keep chanting "kabaddi" in one breath.');
R('easy', 'Quick India GK', 'Which city is known as the Blue City of India?', 'Jodhpur', ['Jaipur', 'Udaipur', 'Jaisalmer'], 'Its old town is full of blue houses under Mehrangarh Fort.');
R('hard', 'Quick India GK', 'In which year was the ₹ rupee symbol introduced?', '2010', ['2004', '2014', '1999'], 'It was designed by D. Udaya Kumar, mixing the Devanagari "र" and the Roman "R".');
R('easy', 'Quick India GK', 'Which festival is called the festival of colours?', 'Holi', ['Diwali', 'Pongal', 'Onam'], 'Holi welcomes spring. White clothes rarely survive it.');
R('moderate', 'Quick India GK', 'Bharatanatyam comes from which state?', 'Tamil Nadu', ['Kerala', 'Odisha', 'Karnataka'], 'It is one of the oldest classical dance forms in India.');
R('moderate', 'Quick India GK', 'Kathakali is a classical dance form of which state?', 'Kerala', ['Tamil Nadu', 'Manipur', 'Andhra Pradesh'], 'Dancers wear bold green face make-up, which can take hours to apply.');
R('easy', 'Quick India GK', 'What does ISRO stand for?', 'Indian Space Research Organisation', ['Indian Science and Rocket Office', 'International Space Research Organisation', 'Indian Satellite Research Office'], 'ISRO started in 1969. In the early 1960s, rocket parts were famously carried on bicycles.');
R('easy', 'Quick India GK', 'Which is the longest river in India?', 'Ganga', ['Godavari', 'Brahmaputra', 'Yamuna'], 'It flows over 2,500 km from the Himalayas to the Bay of Bengal.');
R('moderate', 'Quick India GK', "Major Dhyan Chand's birthday, 29 August, is celebrated as…", 'National Sports Day', ["Teachers' Day", "Children's Day", 'Hockey Day'], 'The hockey wizard helped India win three Olympic golds.');
R('easy', 'Quick India GK', "Who wrote India's national anthem?", 'Rabindranath Tagore', ['Bankim Chandra Chatterjee', 'Sarojini Naidu', 'Subramania Bharati'], 'Tagore also wrote the national anthem of Bangladesh.');
R('easy', 'Quick India GK', 'Which state produces the most tea in India?', 'Assam', ['Kerala', 'West Bengal', 'Tamil Nadu'], 'Assam tea is strong and malty, perfect for kadak chai.');
R('easy', 'Quick India GK', 'What does UPI stand for?', 'Unified Payments Interface', ['United Payment India', 'Universal Pay Instant', 'Unified Phone Identity'], 'The vegetable vendor now prefers UPI over cash.');
R('easy', 'Quick India GK', 'The Gateway of India is in which city?', 'Mumbai', ['Delhi', 'Kolkata', 'Chennai'], 'It was built to welcome King George V and Queen Mary, though it was finished after their 1911 visit.');
R('moderate', 'Quick India GK', 'What does PIN stand for in an Indian PIN code?', 'Postal Index Number', ['Personal Identity Number', 'Post In Nation', 'Public Index Network'], 'The six-digit PIN system began in 1972.');

/* ---------------- Emoji Quiz: India ---------------- */
emo('moderate', 'india', 'Bollywood', '1️⃣ 🐯', 'Ek Tha Tiger', ['Tiger Zinda Hai', 'Sher Khan', 'Baaghi'], 'Salman Khan as a RAW agent. "Ek" means one.');
emo('moderate', 'india', 'Bollywood', '⭐ ⭐ 🌍 ⬇️', 'Taare Zameen Par', ['Chandni', 'Dharti Ke Lal', 'Sitara'], '"Stars on the ground": a film about a boy with dyslexia and the teacher who gets him.');
emo('moderate', 'india', 'Bollywood', '👸 ✈️ 🗼', 'Queen', ['Tanu Weds Manu', 'English Vinglish', 'Piku'], 'Kangana Ranaut goes on her honeymoon to Paris alone, and has the time of her life.');
emo('easy', 'india', 'Bollywood', '🏑 👩‍👩‍👧‍👧 🇮🇳', 'Chak De! India', ['Dangal', 'Mary Kom', 'Lagaan'], 'Shah Rukh Khan coaches the women\'s hockey team. "Sattar minute!"');
emo('easy', 'india', 'Bollywood', '🏃 🧔 🏃', 'Bhaag Milkha Bhaag', ['Paan Singh Tomar', 'Run', 'Jo Jeeta Wohi Sikandar'], 'Based on "The Flying Sikh" Milkha Singh.');
emo('moderate', 'india', 'Bollywood', '⭕ 💰', 'Golmaal', ['Dhamaal', 'Phir Hera Pheri', 'Total Dhamaal'], '"Gol" (round) + "maal" (stuff). The series is loved for its chaotic comedy.');
emo('easy', 'india', 'South Cinema', '®️ ®️ ®️', 'RRR', ['KGF', 'Pushpa', 'Vikram'], 'Three Rs for the film\'s three letters. Rise, Roar, Revolt.');
emo('easy', 'india', 'South Cinema', '🌸 🔥', 'Pushpa', ['Kantara', 'Baahubali', 'Jailer'], '"Pushpa" means flower, but he says he\'s fire. "Jhukega nahi!"');
emo('moderate', 'india', 'Bollywood', '👽 📻', 'PK', ['Koi... Mil Gaya', 'Ra.One', 'Robot'], 'Aamir Khan plays an alien who loses the remote to his spaceship.');
emo('moderate', 'india', 'Bollywood', '🏚️ 🧢 🎤', 'Gully Boy', ['Rockstar', 'Aashiqui 2', 'Jab Tak Hai Jaan'], 'Inspired by Mumbai street rappers. "Apna time aayega!"');
emo('moderate', 'india', 'Bollywood', '❤️ 👰 🚂', 'Dilwale Dulhania Le Jayenge', ['Kuch Kuch Hota Hai', 'Jab We Met', 'Chennai Express'], 'The train scene where Simran runs to Raj is pure Bollywood magic.');
emo('moderate', 'india', 'Bollywood', '👊 🩺', 'Munna Bhai M.B.B.S.', ['Dabangg', 'Doctor G', 'Ghajini'], 'A gangster pretends to be a doctor and spreads "jadoo ki jhappi".');
emo('moderate', 'india', 'Bollywood', '🍬 🤐', 'Barfi!', ['Jalebi', 'Laddoo', 'Piku'], 'Ranbir Kapoor plays a charming young man who can\'t hear or speak.');
emo('moderate', 'india', 'Bollywood', '🪖 👨‍🦲', 'Jawan', ['Pathaan', 'Uri', 'Shershaah'], 'Shah Rukh Khan with a shaved head, and more than one role.');
emo('easy', 'india', 'Indian City', '🌧️ 🚂 🎬 🌊', 'Mumbai', ['Delhi', 'Kolkata', 'Chennai'], 'Monsoon, local trains, Bollywood and the sea: the city never sleeps.');
emo('easy', 'india', 'Indian Place', '🏖️ 🛵 🥥', 'Goa', ['Kerala', 'Puducherry', 'Andaman'], 'Beaches, scooters and coconuts. Every office trip plan starts here and ends in a group chat.');
emo('moderate', 'india', 'Indian City', '🍛 💎 🕌', 'Hyderabad', ['Lucknow', 'Agra', 'Bhopal'], 'Biryani, pearls and the Charminar.');
emo('easy', 'india', 'Indian City', '🕌 ❤️', 'Agra', ['Delhi', 'Lucknow', 'Jaipur'], 'The Taj Mahal was built by Shah Jahan in memory of Mumtaz Mahal.');
emo('moderate', 'india', 'Indian Place', '🍵 🚂 🏔️', 'Darjeeling', ['Shimla', 'Ooty', 'Munnar'], 'Tea gardens, the toy train and a view of Kangchenjunga.');
emo('moderate', 'india', 'Indian Place', '🛶 🌴 🐘', 'Kerala', ['Assam', 'Goa', 'Karnataka'], 'Backwaters, coconut palms and temple elephants.');
emo('easy', 'india', 'Desi Phrase', '☕ 💬', 'Chai pe charcha', ['Garam chai', 'Chai ki tapri', 'Cutting chai'], 'A chat over tea: where most office decisions really get made.');
emo('easy', 'india', 'Desi Phrase', '⏰ ➡️ 🗑️', 'Timepass', ['Time waste', 'Overtime', 'Part-time'], 'Indian English for killing time, usually with peanuts.');
emo('moderate', 'india', 'Desi Phrase', '💰 ✅', 'Paisa vasool', ['Paisa hi paisa', 'Kanjoos', 'Dhan dhana dhan'], 'Value for money, the highest praise for any film or buffet.');
emo('moderate', 'india', 'Desi Phrase', '❤️ 🙏 ➕', 'Yeh dil maange more', ['Dil to pagal hai', 'Dil hai ki manta nahin', 'Dil se'], 'A famous cola slogan, later made legendary by Kargil hero Captain Vikram Batra.');

/* ---------------- Emoji Quiz: global ---------------- */
emo('easy', 'global', 'Hollywood', '🧙‍♂️ 💍 🌋', 'The Lord of the Rings', ['Harry Potter', 'The Hobbit', 'Narnia'], 'One ring to rule them all, and one volcano to destroy it.');
emo('easy', 'global', 'Hollywood', '🦇 🧔', 'Batman', ['Spider-Man', 'Superman', 'Ant-Man'], 'He has no superpowers, just gadgets and a lot of money.');
emo('easy', 'global', 'Hollywood', '🐠 🔍', 'Finding Nemo', ['Shark Tale', 'The Little Mermaid', 'Moana'], 'Dory\'s motto: "Just keep swimming".');
emo('easy', 'global', 'Hollywood', '🏴‍☠️ 🚢 🌊', 'Pirates of the Caribbean', ['Titanic', 'Waterworld', 'Moby Dick'], 'Captain Jack Sparrow, "savvy?"');
emo('easy', 'global', 'Hollywood', '🧸 🚀 🤠', 'Toy Story', ['Cars', 'Up', 'Inside Out'], "To infinity and beyond! It was the world's first fully computer-animated feature film.");
emo('moderate', 'global', 'Hollywood', '👽 ☎️ 🏠', 'E.T. the Extra-Terrestrial', ['Men in Black', 'Avatar', 'Close Encounters'], '"E.T. phone home." The bicycle-and-moon scene became a famous logo.');
emo('moderate', 'global', 'Hollywood', '🦈 🏖️ 😱', 'Jaws', ['The Meg', 'Deep Blue Sea', 'Sharknado'], 'This 1975 film made a whole generation scared of the beach.');
emo('easy', 'global', 'Hollywood', '⭐ ⚔️', 'Star Wars', ['Star Trek', 'Guardians of the Galaxy', 'Dune'], 'May the Force be with you.');
emo('moderate', 'global', 'Hollywood', '🍫 🏭 🎫', 'Charlie and the Chocolate Factory', ['Willy\'s Sweets', 'Matilda', 'Wonka Bars'], 'Five golden tickets, one very strange factory tour.');
emo('easy', 'global', 'Country', '🍕 🍝 🛵', 'Italy', ['Spain', 'Greece', 'France'], 'Pizza, pasta and Vespa scooters.');
emo('easy', 'global', 'Country', '🗼 🥐 🍷', 'France', ['Belgium', 'Italy', 'Switzerland'], 'France is the most visited country in the world.');
emo('easy', 'global', 'Country', '🍣 🗻 🌸', 'Japan', ['China', 'South Korea', 'Thailand'], 'Sushi, Mount Fuji and cherry blossom season.');
emo('easy', 'global', 'Country', '🦘 🏄 🐨', 'Australia', ['New Zealand', 'South Africa', 'Fiji'], 'Kangaroos outnumber people there.');
emo('easy', 'global', 'Country', '🍁 🏒 🫎', 'Canada', ['Russia', 'Norway', 'Finland'], 'The maple leaf is on its flag.');
emo('easy', 'global', 'Country', '🌮 🌵 🪅', 'Mexico', ['Spain', 'Peru', 'Argentina'], 'Tacos, cacti and piñatas.');
emo('moderate', 'global', 'Country', '🌷 🚲 🧀', 'Netherlands', ['Denmark', 'Belgium', 'Germany'], 'The Dutch have more bicycles than people.');
emo('moderate', 'global', 'Country', '🧀 ⌚ 🏔️', 'Switzerland', ['Austria', 'Norway', 'France'], 'Cheese, watches and the Alps. And chocolate, of course.');
emo('easy', 'global', 'Country', '🐫 🏜️ 🔺', 'Egypt', ['Morocco', 'Saudi Arabia', 'Jordan'], 'The Great Pyramid was the tallest man-made structure for thousands of years.');
emo('moderate', 'global', 'Country', '☕ 💃 ⚽', 'Brazil', ['Colombia', 'Argentina', 'Portugal'], 'Coffee, samba and five football World Cups.');
emo('easy', 'global', 'Word', '🌧️ 🎀', 'Rainbow', ['Rainfall', 'Raincoat', 'Ribbon'], 'Rain + bow. Simple once you see it!');
emo('easy', 'global', 'Word', '🍯 🌙', 'Honeymoon', ['Moonlight', 'Sweetheart', 'Honeybee'], 'Honey + moon.');
emo('easy', 'global', 'Word', '⭐ 🐟', 'Starfish', ['Goldfish', 'Swordfish', 'Sunfish'], 'Starfish aren\'t fish at all. Scientists prefer "sea star".');
emo('easy', 'global', 'Word', '☀️ 🌻', 'Sunflower', ['Daisy', 'Sunshine', 'Marigold'], 'Young sunflowers turn to follow the sun across the sky.');
emo('moderate', 'global', 'Word', '🐉 🪰', 'Dragonfly', ['Firefly', 'Butterfly', 'Horsefly'], 'Dragonflies were around long before dinosaurs.');
emo('moderate', 'global', 'Phrase', '🧊 🔨', 'Break the ice', ['Cold feet', 'Ice age', 'Hammer time'], 'What every team quiz is secretly for.');
emo('moderate', 'global', 'Phrase', '🌧️ 🐱 🐶', "It's raining cats and dogs", ['Fighting like cats and dogs', 'Puppy love', 'Cat nap'], 'Meaning: it\'s raining really hard. No pets fall from the sky.');
emo('easy', 'global', 'Phrase', '🍰 ✅', 'A piece of cake', ['Have your cake', 'Icing on the cake', 'Cake walk'], 'Meaning: very easy. Like this question.');
emo('moderate', 'global', 'Phrase', '🐱 👜 ⬆️', 'Let the cat out of the bag', ['Curiosity killed the cat', 'Cat got your tongue', 'Bag of tricks'], 'Meaning: reveal a secret by accident.');
emo('hard', 'global', 'Phrase', '🐦 🐦 🪨', 'Kill two birds with one stone', ['A bird in the hand', 'Birds of a feather', 'Early bird'], 'Meaning: get two things done with one action. No birds were harmed in this quiz.');
emo('hard', 'global', 'Phrase', '🌍 🔥', 'Global warming', ['Fire planet', 'Hot spot', 'Earth day'], 'Not a joke, but an easy emoji to decode.');

writeFileSync(new URL('./added_2026-12-21.json', import.meta.url), JSON.stringify(out, null, 1));
const c = (f) => out.reduce((m, q) => ((m[f(q)] = (m[f(q)] || 0) + 1), m), {});
console.log(out.length, 'written', JSON.stringify(c((q) => q.roundType)), JSON.stringify(c((q) => q.region)), JSON.stringify(c((q) => q.difficulty)));
