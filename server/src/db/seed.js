const bcrypt = require('bcryptjs');
const migrate = require('./migrate');
const { pool } = require('./pool');
const { createEvent } = require('../services/event.service');

const days = (n) => new Date(Date.now() + n * 24 * 60 * 60 * 1000);

async function seed() {
  await migrate();
  const hash = await bcrypt.hash('admin12345', 10);
  const { rows: [admin] } = await pool.query(
    `INSERT INTO users (name, email, password_hash, role) VALUES ('Admin', 'admin@seatsync.dev', $1, 'admin')
     ON CONFLICT (email) DO UPDATE SET role = 'admin' RETURNING id`,
    [hash],
  );

  const events = [
    { title: 'Indie Rock Night', category: 'Music', venue: 'Hard Rock Cafe, Hyderabad', startsAt: days(7), priceCents: 79900, rows: 6, seatsPerRow: 10,
      description: 'Four of the city\'s best indie bands on one stage, from shoegaze to garage rock. Doors open an hour early.' },
    { title: 'Stand-up Comedy Special', category: 'Comedy', venue: 'Shilpakala Vedika, Hyderabad', startsAt: days(14), priceCents: 49900, rows: 8, seatsPerRow: 12,
      description: 'Ninety minutes of brand-new material from three touring comics. Recommended for ages 16+.' },
    { title: 'JS Conf India Meetup', category: 'Tech', venue: 'T-Hub, Hyderabad', startsAt: days(21), priceCents: 0, rows: 5, seatsPerRow: 8,
      description: 'Talks on React Server Components, edge runtimes and Node.js performance, followed by networking.' },
    { title: 'Sunburn Arena Live', category: 'Music', venue: 'Gachibowli Stadium, Hyderabad', startsAt: days(28), priceCents: 149900, rows: 10, seatsPerRow: 14,
      description: 'A night of electronic music with a full light and laser show.' },
    { title: 'Hyderabad FC vs Kerala Blasters', category: 'Sports', venue: 'GMC Balayogi Stadium', startsAt: days(10), priceCents: 29900, rows: 8, seatsPerRow: 14,
      description: 'Catch the southern derby live from the stands.' },
    { title: 'Hamlet - A Modern Retelling', category: 'Theatre', venue: 'Ravindra Bharathi, Hyderabad', startsAt: days(18), priceCents: 39900, rows: 7, seatsPerRow: 12,
      description: 'Shakespeare\'s tragedy reimagined in a present-day tech startup.' },
  ];
  let created = 0;
  for (const e of events) {
    // Re-running the seed fills in details for existing events instead of duplicating them.
    const { rowCount } = await pool.query(
      'UPDATE events SET category = $1, description = $2 WHERE title = $3',
      [e.category, e.description, e.title],
    );
    if (!rowCount) {
      await createEvent(e, admin.id);
      created += 1;
    }
  }
  console.log(`admin@seatsync.dev / admin12345 ready; ${created} new event(s) created`);
}

seed()
  .then(() => pool.end())
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
