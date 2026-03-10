# Virtual Scrolling Testing Guide

## Overview
This document provides a comprehensive checklist for verifying virtual scrolling performance with 1000+ items.

---

## 1. Generate Test Data

### Run the Seed Script
```bash
cd backend
npx ts-node scripts/seed-large-board.ts
```

This creates:
- 1 board with 2000 items
- 5 groups (400 items each)
- 5 columns with values per item
- Various statuses, priorities, dates

### Verify Data Created
```sql
-- Check item count
SELECT COUNT(*) FROM items WHERE board_id = '<board_id>';
-- Should return 2000
```

---

## 2. Manual Test Checklist

### A. Initial Load Test
- [ ] Open the test board in browser
- [ ] **Expected**: Board loads in <2 seconds
- [ ] **Expected**: Only ~20-50 rows visible in DOM (not 2000)
- [ ] Check DevTools Elements tab: count `<div>` elements in the scroll container

### B. Scroll Smoothness Test
- [ ] Scroll slowly down through the list
- [ ] **Expected**: 60 FPS (use FpsDisplay component or Chrome DevTools Performance)
- [ ] **Expected**: No blank gaps or flashing
- [ ] **Expected**: No jank or stuttering

- [ ] Scroll rapidly (flick scroll)
- [ ] **Expected**: Content appears quickly, may briefly show placeholder
- [ ] **Expected**: No crash or freeze

- [ ] Scroll to bottom
- [ ] **Expected**: Last item renders correctly
- [ ] **Expected**: Group headers remain correct

- [ ] Scroll back to top
- [ ] **Expected**: First items render correctly
- [ ] **Expected**: No duplicate rows

### C. Row Rendering Verification
- [ ] Open Chrome DevTools → Elements
- [ ] Count rows in scroll container while scrolling
- [ ] **Expected**: Count stays roughly constant (20-50), NOT 2000
- [ ] Check `transform: translateY()` values are updating

### D. Interaction Test
- [ ] Click on a row
- [ ] **Expected**: Row click handler fires correctly
- [ ] **Expected**: Correct item data passed

- [ ] Edit a cell value
- [ ] **Expected**: Only that cell/row re-renders (check console logs)
- [ ] **Expected**: Other rows don't re-render

### E. Memory Test
- [ ] Open Chrome DevTools → Memory
- [ ] Take heap snapshot before scrolling
- [ ] Scroll through entire list multiple times
- [ ] Take heap snapshot after
- [ ] **Expected**: Memory increase <50MB (no memory leak)
- [ ] **Expected**: No accumulating detached DOM nodes

### F. Group Collapse Test (if implemented)
- [ ] Collapse a group
- [ ] **Expected**: Items virtualize correctly with fewer rows
- [ ] Expand the group
- [ ] **Expected**: Items re-appear correctly

---

## 3. Diagnostic Tools Usage

### Add FPS Monitor
```tsx
// In VirtualizedTableView.tsx
import { FpsDisplay, useScrollPerformance } from '../utils/virtualScrollDiagnostics';

export function VirtualizedTableView({ ... }) {
  const parentRef = useRef(null);
  const { fps, isScrolling } = useScrollPerformance(parentRef);
  
  return (
    <>
      <FpsDisplay fps={fps} isScrolling={isScrolling} />
      {/* rest of component */}
    </>
  );
}
```

### Add Stats Panel
```tsx
import { VirtualStatsPanel } from '../utils/virtualScrollDiagnostics';

// Inside component:
<VirtualStatsPanel stats={{
  totalItems: flatRows.length,
  renderedItems: rowVirtualizer.getVirtualItems().length,
  viewportStart: rowVirtualizer.getVirtualItems()[0]?.index ?? 0,
  viewportEnd: rowVirtualizer.getVirtualItems().slice(-1)[0]?.index ?? 0,
  scrollTop: parentRef.current?.scrollTop ?? 0,
  containerHeight: parentRef.current?.clientHeight ?? 0,
}} />
```

### Track Row Renders
```tsx
import { useRenderCount, useMountLogger } from '../utils/virtualScrollDiagnostics';

const ItemRow = memo(function ItemRow({ item, ... }) {
  useRenderCount(`Row-${item.id}`);
  useMountLogger(`Row-${item.id}`);
  // ...
});
```

### Visual Row Highlighting
Add to your CSS temporarily:
```css
.virtual-row-debug {
  outline: 2px solid red !important;
  outline-offset: -2px;
}
.virtual-row-debug::before {
  content: attr(data-virtual-index);
  position: absolute;
  top: 0;
  right: 0;
  background: red;
  color: white;
  font-size: 10px;
  padding: 2px 4px;
  z-index: 1000;
}
```

Then add to rows:
```tsx
<div className="virtual-row-debug" data-virtual-index={virtualRow.index}>
```

---

## 4. Chrome DevTools Profiling

### Performance Tab
1. Open DevTools → Performance
2. Click Record
3. Scroll through the list for 5-10 seconds
4. Stop recording
5. **Check for**:
   - Long tasks (red bars) > 50ms
   - Frame drops (gaps in frames)
   - Excessive scripting time

### React DevTools Profiler
1. Install React DevTools extension
2. Open Profiler tab
3. Click Record
4. Scroll through list
5. Stop recording
6. **Check for**:
   - Components rendering unnecessarily
   - High render times per component
   - Components re-rendering on every scroll

---

## 5. Common Issues & Fixes

### Issue: Blank gaps while scrolling
**Cause**: `overscan` too low or row height estimation wrong
**Fix**:
```tsx
const rowVirtualizer = useVirtualizer({
  overscan: 10, // Increase from 5 to 10-15
});
```

### Issue: Rows jump/jitter
**Cause**: Variable height not measured correctly
**Fix**:
```tsx
// Ensure measureElement ref is attached
<div ref={rowVirtualizer.measureElement}>
```

### Issue: All 2000 rows in DOM
**Cause**: Virtualization not working - check scroll container setup
**Fix**:
```tsx
// Parent MUST have fixed height and overflow
<div 
  ref={parentRef}
  style={{ height: '500px', overflow: 'auto' }}
>
```

### Issue: Wrong row renders after scroll
**Cause**: Using array index as key instead of stable ID
**Fix**:
```tsx
// BAD
{items.map((item, index) => <Row key={index} />)}

// GOOD
{virtualItems.map((virtual) => <Row key={virtual.key} />)}
```

### Issue: Entire board re-renders on cell edit
**Cause**: Missing memoization or unstable callbacks
**Fix**:
```tsx
// Memoize row component
const ItemRow = memo(function ItemRow({ ... }) { ... });

// Use useCallback for handlers
const handleCellUpdate = useCallback((id, col, val) => {
  // ...
}, []);
```

### Issue: Memory leak during long scroll sessions
**Cause**: Event listeners or subscriptions not cleaned up
**Fix**:
```tsx
useEffect(() => {
  const handler = () => { ... };
  element.addEventListener('scroll', handler);
  return () => element.removeEventListener('scroll', handler);
}, []);
```

### Issue: Scroll position resets on data update
**Cause**: Key changes causing remount
**Fix**: Use stable keys based on item ID, not array position

### Issue: Horizontal scroll breaks virtualization
**Cause**: Width calculations incorrect
**Fix**: Ensure total width is calculated and set on inner container

---

## 6. Performance Benchmarks

| Metric | Poor | Acceptable | Good |
|--------|------|------------|------|
| Initial render | >3s | 1-3s | <1s |
| Scroll FPS | <30 | 30-55 | 55-60 |
| DOM nodes | >500 | 100-500 | <100 |
| Memory increase | >100MB | 50-100MB | <50MB |
| Cell edit re-render | Entire board | Multiple rows | Single cell |

---

## 7. Cleanup

After testing, remove diagnostic code:
1. Remove `FpsDisplay` and `VirtualStatsPanel` components
2. Remove `useRenderCount` and `useMountLogger` calls
3. Remove `.virtual-row-debug` CSS
4. Optionally delete the test board with 2000 items

---

## 8. Quick Verification Commands

```javascript
// Run in browser console to check DOM node count
document.querySelectorAll('[data-index]').length
// Should be ~20-50, not 2000

// Check if virtualization container exists
document.querySelector('[style*="position: relative"]')
// Should have large height (e.g., 80000px for 2000 rows)

// Verify transform values changing
document.querySelectorAll('[style*="translateY"]').length
// Should match visible row count
```
