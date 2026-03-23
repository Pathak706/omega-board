/**
 * Seed script for Transit Systems Pvt Ltd
 * Sets up workspace, users, sales pipeline board with pharma company targets.
 *
 * Run: npx tsx prisma/seed-transit.ts
 */

import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🚀 Setting up Transit Systems Pvt Ltd...\n');

  // ========================================================================
  // 1. USERS
  // ========================================================================

  const passwordHash = await bcrypt.hash('Transit@2024', 12);

  const rahul = await prisma.user.upsert({
    where: { email: 'pathak@transitsystems.in' },
    update: {},
    create: {
      email: 'pathak@transitsystems.in',
      firstName: 'Rahul',
      lastName: 'Pathak',
      passwordHash,
      systemRole: 'ADMIN',
      isAdmin: true,
      timezone: 'Asia/Kolkata',
    },
  });
  console.log(`✓ User: ${rahul.firstName} ${rahul.lastName} (${rahul.email})`);

  const yogendra = await prisma.user.upsert({
    where: { email: 'yogendra@transitsystems.in' },
    update: {},
    create: {
      email: 'yogendra@transitsystems.in',
      firstName: 'Yogendra',
      lastName: 'Bhatt',
      passwordHash,
      systemRole: 'EDITOR',
      timezone: 'Asia/Kolkata',
    },
  });
  console.log(`✓ User: ${yogendra.firstName} ${yogendra.lastName} (${yogendra.email})`);

  // ========================================================================
  // 2. WORKSPACE
  // ========================================================================

  const workspace = await prisma.workspace.create({
    data: {
      name: 'Transit Systems Pvt Ltd',
      description: 'Operations & Sales CRM for Transit Systems consulting services',
      members: {
        create: [
          { userId: rahul.id, role: 'OWNER' },
          { userId: yogendra.id, role: 'EDITOR' },
        ],
      },
    },
  });
  console.log(`✓ Workspace: ${workspace.name}`);

  // ========================================================================
  // 3. SALES PIPELINE BOARD
  // ========================================================================

  const board = await prisma.board.create({
    data: {
      name: 'Pharma Client Pipeline',
      description: 'Track outreach to pharmaceutical companies — from intro email to closed deal',
      color: '#00c875',
      workspaceId: workspace.id,
      creatorId: rahul.id,
    },
  });
  console.log(`✓ Board: ${board.name}`);

  // -- Columns --
  const columns = await Promise.all([
    prisma.column.create({
      data: {
        boardId: board.id, title: 'Owner', type: 'PEOPLE', position: 0,
        settings: {},
      },
    }),
    prisma.column.create({
      data: {
        boardId: board.id, title: 'Stage', type: 'STATUS', position: 1,
        settings: {
          labels: [
            { id: 's1', label: 'Intro Email Sent', color: '#c4c4c4' },
            { id: 's2', label: 'Meeting Scheduled', color: '#579bfc' },
            { id: 's3', label: 'Meeting Done', color: '#fdab3d' },
            { id: 's4', label: 'Proposal Sent', color: '#a25ddc' },
            { id: 's5', label: 'Negotiation', color: '#ff642e' },
            { id: 's6', label: 'Won', color: '#00c875' },
            { id: 's7', label: 'Lost', color: '#e2445c' },
          ],
        },
      },
    }),
    prisma.column.create({
      data: {
        boardId: board.id, title: 'Contact Person', type: 'TEXT', position: 2,
        settings: {},
      },
    }),
    prisma.column.create({
      data: {
        boardId: board.id, title: 'Contact Email', type: 'EMAIL', position: 3,
        settings: {},
      },
    }),
    prisma.column.create({
      data: {
        boardId: board.id, title: 'Phone', type: 'PHONE', position: 4,
        settings: {},
      },
    }),
    prisma.column.create({
      data: {
        boardId: board.id, title: 'Location', type: 'TEXT', position: 5,
        settings: {},
      },
    }),
    prisma.column.create({
      data: {
        boardId: board.id, title: 'Priority', type: 'PRIORITY', position: 6,
        settings: {
          labels: [
            { id: 'p1', label: 'Hot', color: '#e2445c' },
            { id: 'p2', label: 'Warm', color: '#fdab3d' },
            { id: 'p3', label: 'Cold', color: '#579bfc' },
          ],
        },
      },
    }),
    prisma.column.create({
      data: {
        boardId: board.id, title: 'Next Action', type: 'TEXT', position: 7,
        settings: {},
      },
    }),
    prisma.column.create({
      data: {
        boardId: board.id, title: 'Follow-up Date', type: 'DATE', position: 8,
        settings: {},
      },
    }),
    prisma.column.create({
      data: {
        boardId: board.id, title: 'Notes', type: 'LONG_TEXT', position: 9,
        settings: {},
      },
    }),
    prisma.column.create({
      data: {
        boardId: board.id, title: 'Services Offered', type: 'TAGS', position: 10,
        settings: {
          options: [
            { id: 't1', label: 'Transit Consulting' },
            { id: 't2', label: 'Supply Chain' },
            { id: 't3', label: 'Logistics' },
            { id: 't4', label: 'Warehousing' },
            { id: 't5', label: 'Distribution' },
          ],
        },
      },
    }),
  ]);

  const [ownerCol, stageCol, contactCol, emailCol, phoneCol, locationCol, priorityCol, nextActionCol, followUpCol, notesCol] = columns;

  // -- Groups (by area) --
  const andheriGroup = await prisma.itemGroup.create({
    data: { boardId: board.id, name: 'Andheri / MIDC Area', color: '#579bfc', position: 0 },
  });
  const cstBkcGroup = await prisma.itemGroup.create({
    data: { boardId: board.id, name: 'CST Road / BKC Area', color: '#a25ddc', position: 1 },
  });
  const westernSuburbsGroup = await prisma.itemGroup.create({
    data: { boardId: board.id, name: 'Goregaon / Kandivali Area', color: '#00c875', position: 2 },
  });

  console.log(`✓ Groups: ${andheriGroup.name}, ${cstBkcGroup.name}, ${westernSuburbsGroup.name}`);

  // -- Companies as Items --
  const companies = [
    // Andheri / MIDC Area
    { name: 'HLL (Hindustan Lever)', location: 'Andheri', group: andheriGroup.id, priority: 'Hot' },
    { name: 'Glenmark Pharmaceuticals', location: 'Andheri', group: andheriGroup.id, priority: 'Hot' },
    { name: 'Encube Ethicals', location: 'Andheri', group: andheriGroup.id, priority: 'Warm' },
    { name: 'Abbott India', location: 'Marol MIDC', group: andheriGroup.id, priority: 'Hot' },
    { name: 'Alembic Pharmaceuticals', location: 'Andheri, Nr. Sahar Airport', group: andheriGroup.id, priority: 'Warm' },

    // CST Road / BKC Area
    { name: 'Indoco Remedies', location: 'CST Road', group: cstBkcGroup.id, priority: 'Warm' },
    { name: 'Harman Finochem', location: 'CST Road', group: cstBkcGroup.id, priority: 'Warm' },
    { name: 'Lupin Limited', location: 'BKC', group: cstBkcGroup.id, priority: 'Hot' },
    { name: 'Centurion Laboratories', location: 'Nr. Hyatt, Santacruz', group: cstBkcGroup.id, priority: 'Cold' },

    // Goregaon / Kandivali Area
    { name: 'Sun Pharmaceutical', location: 'Goregaon East', group: westernSuburbsGroup.id, priority: 'Hot' },
    { name: 'Ajanta Pharma', location: 'Kandivali West', group: westernSuburbsGroup.id, priority: 'Warm' },
    { name: 'Themis Medicare', location: 'Goregaon West', group: westernSuburbsGroup.id, priority: 'Cold' },
  ];

  for (let i = 0; i < companies.length; i++) {
    const c = companies[i]!;
    const item = await prisma.item.create({
      data: {
        boardId: board.id,
        groupId: c.group,
        name: c.name,
        creatorId: rahul.id,
        position: i,
      },
    });

    // Set column values
    const priorityColor = c.priority === 'Hot' ? '#e2445c' : c.priority === 'Warm' ? '#fdab3d' : '#579bfc';

    await Promise.all([
      // Owner: assign Yogendra to all (he's doing the visits)
      prisma.itemValue.create({
        data: {
          itemId: item.id, columnId: ownerCol!.id,
          value: { people: [{ id: yogendra.id, name: `${yogendra.firstName} ${yogendra.lastName}` }] },
        },
      }),
      prisma.itemAssignee.create({
        data: { itemId: item.id, userId: yogendra.id, columnId: ownerCol!.id },
      }),
      // Stage: Intro Email Sent (starting state)
      prisma.itemValue.create({
        data: {
          itemId: item.id, columnId: stageCol!.id,
          value: { label: 'Intro Email Sent', color: '#c4c4c4', statusId: 's1' },
          textValue: 'Intro Email Sent',
        },
      }),
      // Location
      prisma.itemValue.create({
        data: {
          itemId: item.id, columnId: locationCol!.id,
          value: { text: c.location },
          textValue: c.location,
        },
      }),
      // Priority
      prisma.itemValue.create({
        data: {
          itemId: item.id, columnId: priorityCol!.id,
          value: { label: c.priority, color: priorityColor },
          textValue: c.priority,
        },
      }),
      // Next Action
      prisma.itemValue.create({
        data: {
          itemId: item.id, columnId: nextActionCol!.id,
          value: { text: 'Send introductory email' },
          textValue: 'Send introductory email',
        },
      }),
    ]);

    console.log(`  ✓ ${c.name} (${c.location}) — ${c.priority}`);
  }

  // ========================================================================
  // 4. OUTREACH TRACKER BOARD
  // ========================================================================

  const outreachBoard = await prisma.board.create({
    data: {
      name: 'Outreach Activity Log',
      description: 'Track all emails, calls, and meetings with potential clients',
      color: '#579bfc',
      workspaceId: workspace.id,
      creatorId: rahul.id,
    },
  });

  // Columns for outreach
  await Promise.all([
    prisma.column.create({
      data: {
        boardId: outreachBoard.id, title: 'Owner', type: 'PEOPLE', position: 0,
      },
    }),
    prisma.column.create({
      data: {
        boardId: outreachBoard.id, title: 'Type', type: 'STATUS', position: 1,
        settings: {
          labels: [
            { id: 'a1', label: 'Email', color: '#579bfc' },
            { id: 'a2', label: 'Call', color: '#00c875' },
            { id: 'a3', label: 'Visit', color: '#fdab3d' },
            { id: 'a4', label: 'Meeting', color: '#a25ddc' },
            { id: 'a5', label: 'Follow-up', color: '#ff642e' },
          ],
        },
      },
    }),
    prisma.column.create({
      data: {
        boardId: outreachBoard.id, title: 'Company', type: 'TEXT', position: 2,
      },
    }),
    prisma.column.create({
      data: {
        boardId: outreachBoard.id, title: 'Date', type: 'DATE', position: 3,
      },
    }),
    prisma.column.create({
      data: {
        boardId: outreachBoard.id, title: 'Status', type: 'STATUS', position: 4,
        settings: {
          labels: [
            { id: 's1', label: 'Planned', color: '#c4c4c4' },
            { id: 's2', label: 'Done', color: '#00c875' },
            { id: 's3', label: 'No Response', color: '#fdab3d' },
            { id: 's4', label: 'Positive Response', color: '#00c875' },
            { id: 's5', label: 'Rejected', color: '#e2445c' },
          ],
        },
      },
    }),
    prisma.column.create({
      data: {
        boardId: outreachBoard.id, title: 'Notes', type: 'LONG_TEXT', position: 5,
      },
    }),
  ]);

  // Groups
  await prisma.itemGroup.create({
    data: { boardId: outreachBoard.id, name: 'This Week', color: '#579bfc', position: 0 },
  });
  await prisma.itemGroup.create({
    data: { boardId: outreachBoard.id, name: 'Next Week', color: '#00c875', position: 1 },
  });
  await prisma.itemGroup.create({
    data: { boardId: outreachBoard.id, name: 'Completed', color: '#c4c4c4', position: 2 },
  });

  console.log(`✓ Board: ${outreachBoard.name}`);

  // ========================================================================
  // 5. AUTOMATIONS
  // ========================================================================

  // Auto-notify when pipeline stage changes
  await prisma.automation.create({
    data: {
      boardId: board.id,
      name: 'Notify team on stage change',
      description: 'Send notification when any company moves to a new pipeline stage',
      triggerType: 'STATUS_CHANGE',
      triggerConfig: {},
      actions: [
        { type: 'notify', config: { message: '"{itemName}" moved to new stage by {userName}' } },
      ],
      createdById: rahul.id,
    },
  });

  // Auto-notify when deal is won
  await prisma.automation.create({
    data: {
      boardId: board.id,
      name: 'Celebrate when deal is Won!',
      description: 'Notify everyone when a company stage moves to Won',
      triggerType: 'STATUS_CHANGE',
      triggerConfig: { value: 'Won' },
      actions: [
        { type: 'notify', config: { message: '🎉 "{itemName}" is WON! Great work {userName}!' } },
      ],
      createdById: rahul.id,
    },
  });

  console.log('✓ Automations: Stage change notify + Won celebration');

  // ========================================================================
  // 6. DASHBOARD
  // ========================================================================

  const dashboard = await prisma.dashboard.create({
    data: {
      workspaceId: workspace.id,
      name: 'Sales Overview',
      description: 'Pipeline health, outreach progress, and team activity',
      createdById: rahul.id,
    },
  });

  // Pipeline by stage widget
  await prisma.widget.create({
    data: {
      dashboardId: dashboard.id,
      name: 'Pipeline by Stage',
      type: 'PIE',
      gridX: 0, gridY: 0, gridW: 6, gridH: 4,
      config: {
        boards: [{ boardId: board.id }],
        xAxis: { type: 'status', columnId: columns[1]!.id },
        yAxis: { type: 'count' },
      },
    },
  });

  // Priority breakdown widget
  await prisma.widget.create({
    data: {
      dashboardId: dashboard.id,
      name: 'Companies by Priority',
      type: 'BAR',
      gridX: 6, gridY: 0, gridW: 6, gridH: 4,
      config: {
        boards: [{ boardId: board.id }],
        xAxis: { type: 'status', columnId: columns[6]!.id },
        yAxis: { type: 'count' },
      },
    },
  });

  // Companies count
  await prisma.widget.create({
    data: {
      dashboardId: dashboard.id,
      name: 'Total Companies',
      type: 'NUMBER',
      gridX: 0, gridY: 4, gridW: 4, gridH: 2,
      config: {
        boards: [{ boardId: board.id }],
        yAxis: { type: 'count' },
      },
    },
  });

  console.log(`✓ Dashboard: ${dashboard.name} (3 widgets)`);

  // ========================================================================
  // DONE
  // ========================================================================

  console.log('\n========================================');
  console.log('✅ Transit Systems Pvt Ltd is ready!');
  console.log('========================================');
  console.log(`\nLogin credentials:`);
  console.log(`  📧 pathak@transitsystems.in / Transit@2024`);
  console.log(`  📧 yogendra@transitsystems.in / Transit@2024`);
  console.log(`\nWorkspace: Transit Systems Pvt Ltd`);
  console.log(`Boards:`);
  console.log(`  • Pharma Client Pipeline (12 companies, 3 area groups)`);
  console.log(`  • Outreach Activity Log (email/call/visit tracker)`);
  console.log(`Dashboard: Sales Overview (3 widgets)`);
  console.log(`Automations: Stage change notify + Won celebration`);
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
