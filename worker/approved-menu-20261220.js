// One-time data release: the treatment list supplied by MaiSpa on 20 Dec 2026.
// Preserve existing treatment IDs and bookings. A transaction marker prevents
// this release from overwriting subsequent edits made through the admin panel.
const RELEASE = 'approved-massage-menu-2026-12-20';
const MENU = [
  {
    "name": "Relaxation Massage",
    "aliases": [
      "relaxing massage",
      "relaxation massage"
    ],
    "description": "Long, flowing strokes with light-to-medium pressure and warm oil to calm the mind and encourage deeper sleep.",
    "options": [
      [
        30,
        35,
        "ac351012-1d0c-4ec4-8570-793b63060fea"
      ],
      [
        60,
        60,
        "9202539e-e034-4d94-9d4f-cde076746456"
      ],
      [
        90,
        80,
        "1db6406c-706e-4d7f-adc6-6a0c6a739b9b"
      ],
      [
        120,
        110,
        "6d6008b1-239b-44b8-83e1-f466ff032cac"
      ]
    ]
  },
  {
    "name": "Traditional Thai Massage",
    "aliases": [
      "traditional thai massage"
    ],
    "description": "Fully clothed, no oil. Rhythmic acupressure, compression and assisted yoga-like stretching to restore mobility.",
    "options": [
      [
        60,
        65,
        "9b0e9954-38d7-412b-b032-6a50ead6bf34"
      ],
      [
        90,
        90,
        "5cd21ae2-d3dd-4020-a6d6-b121a710bc00"
      ],
      [
        120,
        120,
        "6c0ac7ab-e465-44e7-8102-a84f4bb29b8c"
      ]
    ]
  },
  {
    "name": "Deep Tissue / Sports",
    "aliases": [
      "deep tissue & sports",
      "deep tissue / sports",
      "deep tissue/sports"
    ],
    "description": "Slow, firm pressure with forearms and knuckles to release chronic knots in deep muscle and fascia.",
    "options": [
      [
        30,
        40,
        "561849fd-479a-4b0f-939e-f48394ec5d05"
      ],
      [
        60,
        65,
        "e235fed3-c41f-4fd0-8ffd-ce7981892866"
      ],
      [
        90,
        85,
        "8f19465d-a638-4654-9084-34bf045eb370"
      ],
      [
        120,
        110,
        "4c85b42c-10dd-46ba-ad88-87c228dd21fe"
      ]
    ]
  },
  {
    "name": "Hot Stones",
    "aliases": [
      "hot stones"
    ],
    "description": "Heated basalt stones glided with oil; deep, steady warmth softens tight muscles and melts away stress.",
    "options": [
      [
        60,
        65,
        "5f1fedc2-d272-4c95-bd38-1dfce56c61fc"
      ],
      [
        90,
        90,
        "0057f599-01a3-46ce-9e76-3c92d3b78bde"
      ],
      [
        120,
        120,
        "046ff21c-7bfe-4d62-8545-3b398a409941"
      ]
    ]
  },
  {
    "name": "Foot Massage",
    "aliases": [
      "foot massage"
    ],
    "description": "Firm thumb pressure and kneading on soles, feet and calves, using reflexology-inspired technique to ease tired legs.",
    "options": [
      [
        30,
        35,
        "69b5eab0-93f1-4b23-b6ed-94262b47ced1"
      ],
      [
        60,
        50,
        "b757902e-814c-4cea-9360-9a5498ae2db5"
      ]
    ]
  }
];
let pending;
export function applyApprovedMenu(db) {
  if (!pending) pending = apply(db).catch(error => { pending = undefined; throw error; });
  return pending;
}
async function apply(db) {
  await db.prepare('CREATE TABLE IF NOT EXISTS maispa_data_releases (id TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)').run();
  const marker = await db.prepare('SELECT id FROM maispa_data_releases WHERE id = ?').bind(RELEASE).first();
  if (marker) return;

  const guard = 'NOT EXISTS (SELECT 1 FROM maispa_data_releases WHERE id = ?)';
  const statements = [];
  for (const treatment of MENU) {
    const aliases = treatment.aliases.map(() => '?').join(',');
    for (const [duration, price, id] of treatment.options) {
      // Prefer the published record's ID, otherwise reuse an existing matching
      // duration, including an archived record, before creating a new one.
      statements.push(db.prepare(
        'UPDATE treatments SET name=?,description=?,price=?,duration=?,active=1,updated_at=CURRENT_TIMESTAMP ' +
        'WHERE id=(SELECT id FROM treatments WHERE id=? OR (LOWER(TRIM(name)) IN (' + aliases + ') AND duration=?) ' +
        'ORDER BY CASE WHEN id=? THEN 0 ELSE 1 END, active DESC,id LIMIT 1) AND ' + guard
      ).bind(treatment.name, treatment.description, price, duration, id, ...treatment.aliases, duration, id, RELEASE));
      statements.push(db.prepare(
        'INSERT INTO treatments(id,name,description,price,duration,active) SELECT ?,?,?,?,?,1 ' +
        'WHERE NOT EXISTS (SELECT 1 FROM treatments WHERE LOWER(TRIM(name))=? AND duration=?) AND ' + guard
      ).bind(id, treatment.name, treatment.description, price, duration, treatment.name.toLowerCase(), duration, RELEASE));
    }
  }
  statements.push(db.prepare('INSERT OR IGNORE INTO maispa_data_releases(id) VALUES (?)').bind(RELEASE));
  // D1 batch executes these statements atomically. Parallel Worker isolates
  // re-check the release marker on each guarded UPDATE/INSERT.
  await db.batch(statements);
}
