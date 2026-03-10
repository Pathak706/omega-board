/**
 * Cleanup script to remove "User <number>" prefixes from PEOPLE column values
 * 
 * This script:
 * 1. Finds all ItemValue records for PEOPLE columns
 * 2. Cleans "User <number>" prefixes from the value JSON
 * 3. Updates textValue to contain only the clean name
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface PersonData {
  id?: string;
  name?: string;
  firstName?: string;
  lastName?: string;
}

interface PeopleValue {
  people?: PersonData[];
  names?: string[];
  text?: string;
}

// Extract clean name from messy data like "User 75214105, Nelly Ndikum" or "User 75214105"
function cleanPersonName(name: string): string | null {
  if (!name) return null;
  
  // Pattern: "User <number>" at the start
  const userPattern = /^User\s+\d+(?:,\s*)?/i;
  
  // Remove "User <number>" prefix
  let cleaned = name.replace(userPattern, '').trim();
  
  // If nothing left after removing prefix, the name was just "User <number>"
  if (!cleaned) return null;
  
  // Replace hyphens with spaces for names like "Bharat-Kumar" -> "Bharat Kumar"
  cleaned = cleaned.replace(/-/g, ' ');
  
  return cleaned;
}

// Clean a single person object
function cleanPersonObject(person: PersonData): PersonData | null {
  const cleaned: PersonData = { ...person };
  
  // Clean the name field
  if (person.name) {
    const cleanedName = cleanPersonName(person.name);
    if (cleanedName) {
      cleaned.name = cleanedName;
    } else if (person.name.match(/^User\s+\d+$/i)) {
      // Name is just "User <number>", try to keep firstName/lastName if available
      if (person.firstName || person.lastName) {
        cleaned.name = `${person.firstName || ''} ${person.lastName || ''}`.trim() || undefined;
      } else {
        return null; // No usable name data
      }
    }
  }
  
  // Clean the id field if it has "User <number>" format
  if (person.id && person.id.match(/^user\s+\d+$/i)) {
    // Generate a new clean ID
    cleaned.id = `person_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  }
  
  return cleaned;
}

// Process a PEOPLE column value
function cleanPeopleValue(value: unknown): { cleaned: unknown; textValue: string } | null {
  if (!value) return null;
  
  let parsed: PeopleValue;
  
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value);
    } catch {
      // Not JSON, treat as plain text
      const cleaned = cleanPersonName(value);
      return cleaned ? { cleaned: { text: cleaned }, textValue: cleaned } : null;
    }
  } else {
    parsed = value as PeopleValue;
  }
  
  const result: PeopleValue = {};
  const cleanedNames: string[] = [];
  
  // Clean people array
  if (parsed.people && Array.isArray(parsed.people)) {
    const cleanedPeople: PersonData[] = [];
    
    for (const person of parsed.people) {
      const cleaned = cleanPersonObject(person);
      if (cleaned && cleaned.name) {
        cleanedPeople.push(cleaned);
        cleanedNames.push(cleaned.name);
      }
    }
    
    if (cleanedPeople.length > 0) {
      result.people = cleanedPeople;
    }
  }
  
  // Clean names array
  if (parsed.names && Array.isArray(parsed.names)) {
    const cleaned = parsed.names
      .map(n => cleanPersonName(n))
      .filter((n): n is string => n !== null);
    
    if (cleaned.length > 0) {
      result.names = cleaned;
      cleanedNames.push(...cleaned);
    }
  }
  
  // Clean text field
  if (parsed.text) {
    const cleaned = cleanPersonName(parsed.text);
    if (cleaned) {
      result.text = cleaned;
      cleanedNames.push(cleaned);
    }
  }
  
  if (Object.keys(result).length === 0) return null;
  
  // Generate textValue from all cleaned names
  const textValue = [...new Set(cleanedNames)].join(', ');
  
  return { cleaned: result, textValue };
}

async function main() {
  console.log('Starting PEOPLE column data cleanup...\n');
  
  // Find all PEOPLE columns
  const peopleColumns = await prisma.column.findMany({
    where: { type: 'PEOPLE' },
    select: { id: true, title: true, boardId: true },
  });
  
  console.log(`Found ${peopleColumns.length} PEOPLE columns\n`);
  
  let totalUpdated = 0;
  let totalSkipped = 0;
  let totalErrors = 0;
  
  for (const column of peopleColumns) {
    console.log(`Processing column: "${column.title}" (${column.id})`);
    
    // Get all values for this column
    const values = await prisma.itemValue.findMany({
      where: { columnId: column.id },
      select: { id: true, value: true, textValue: true },
    });
    
    console.log(`  Found ${values.length} values to process`);
    
    let columnUpdated = 0;
    
    for (const itemValue of values) {
      try {
        const cleanResult = cleanPeopleValue(itemValue.value);
        
        if (!cleanResult) {
          totalSkipped++;
          continue;
        }
        
        const { cleaned, textValue } = cleanResult;
        
        // Check if update is needed
        const currentTextValue = itemValue.textValue || '';
        const needsUpdate = 
          JSON.stringify(cleaned) !== JSON.stringify(itemValue.value) ||
          textValue !== currentTextValue;
        
        if (needsUpdate) {
          await prisma.itemValue.update({
            where: { id: itemValue.id },
            data: {
              value: cleaned as any,
              textValue: textValue,
            },
          });
          
          columnUpdated++;
          totalUpdated++;
          
          // Log sample updates
          if (columnUpdated <= 3) {
            console.log(`    Updated: "${currentTextValue}" -> "${textValue}"`);
          }
        } else {
          totalSkipped++;
        }
      } catch (error) {
        console.error(`    Error processing value ${itemValue.id}:`, error);
        totalErrors++;
      }
    }
    
    console.log(`  Updated ${columnUpdated} values\n`);
  }
  
  console.log('\n========== CLEANUP COMPLETE ==========');
  console.log(`Total updated: ${totalUpdated}`);
  console.log(`Total skipped: ${totalSkipped}`);
  console.log(`Total errors: ${totalErrors}`);
}

main()
  .catch((error) => {
    console.error('Cleanup failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
