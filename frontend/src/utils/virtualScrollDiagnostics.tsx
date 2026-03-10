// ============================================================================
// VIRTUAL SCROLL DIAGNOSTICS - Debug helpers for testing virtualization
// ============================================================================
//
// Drop these utilities into your components temporarily to verify
// virtual scrolling is working correctly.
//
// REMOVE THESE IN PRODUCTION!
// ============================================================================

import React, { useEffect, useRef, useState } from 'react';

// ============================================================================
// 1. RENDER COUNTER - Track component render counts
// ============================================================================

/**
 * Hook to count and log component renders
 * 
 * Usage:
 *   const renderCount = useRenderCount('ItemRow');
 *   // Logs: "[ItemRow] Render #1", "[ItemRow] Render #2", etc.
 */
export function useRenderCount(componentName: string): number {
  const renderCount = useRef(0);
  renderCount.current += 1;
  
  useEffect(() => {
    console.log(`[${componentName}] Render #${renderCount.current}`);
  });
  
  return renderCount.current;
}

/**
 * HOC to wrap any component with render counting
 * 
 * Usage:
 *   const TrackedItemRow = withRenderCount(ItemRow, 'ItemRow');
 */
export function withRenderCount<P extends object>(
  Component: React.ComponentType<P>,
  name: string
): React.FC<P> {
  return function TrackedComponent(props: P) {
    useRenderCount(name);
    return <Component {...props} />;
  };
}

// ============================================================================
// 2. MOUNT/UNMOUNT LOGGER - Track when rows enter/leave DOM
// ============================================================================

/**
 * Hook to log when component mounts/unmounts
 * 
 * Usage in row component:
 *   useMountLogger(`Row-${item.id}`);
 *   // Logs: "[Row-abc123] MOUNTED", "[Row-abc123] UNMOUNTED"
 */
export function useMountLogger(id: string): void {
  useEffect(() => {
    console.log(`%c[${id}] MOUNTED`, 'color: green; font-weight: bold');
    
    return () => {
      console.log(`%c[${id}] UNMOUNTED`, 'color: red; font-weight: bold');
    };
  }, [id]);
}

// ============================================================================
// 3. VISIBLE ROW HIGHLIGHTER - Visual indicator for rendered rows
// ============================================================================

/**
 * CSS class to highlight virtualized rows
 * Add this to your global CSS temporarily:
 * 
 * .virtual-row-debug {
 *   outline: 2px solid red !important;
 *   outline-offset: -2px;
 * }
 * .virtual-row-debug::before {
 *   content: attr(data-virtual-index);
 *   position: absolute;
 *   top: 0;
 *   right: 0;
 *   background: red;
 *   color: white;
 *   font-size: 10px;
 *   padding: 2px 4px;
 *   z-index: 1000;
 * }
 */

// ============================================================================
// 4. VIRTUALIZATION STATS PANEL - Live viewport statistics
// ============================================================================

interface VirtualStats {
  totalItems: number;
  renderedItems: number;
  viewportStart: number;
  viewportEnd: number;
  scrollTop: number;
  containerHeight: number;
}

/**
 * Floating panel showing virtualization stats
 * 
 * Usage:
 *   <VirtualStatsPanel stats={{
 *     totalItems: 2000,
 *     renderedItems: virtualItems.length,
 *     viewportStart: virtualItems[0]?.index ?? 0,
 *     viewportEnd: virtualItems[virtualItems.length - 1]?.index ?? 0,
 *     scrollTop: parentRef.current?.scrollTop ?? 0,
 *     containerHeight: parentRef.current?.clientHeight ?? 0,
 *   }} />
 */
export function VirtualStatsPanel({ stats }: { stats: VirtualStats }) {
  return (
    <div
      style={{
        position: 'fixed',
        bottom: 20,
        right: 20,
        background: 'rgba(0,0,0,0.85)',
        color: '#00ff00',
        padding: 12,
        borderRadius: 8,
        fontFamily: 'monospace',
        fontSize: 12,
        zIndex: 9999,
        minWidth: 220,
      }}
    >
      <div style={{ fontWeight: 'bold', marginBottom: 8, color: '#fff' }}>
        📊 Virtual Scroll Stats
      </div>
      <div>Total items: <b>{stats.totalItems}</b></div>
      <div>Rendered: <b style={{ color: '#00ff00' }}>{stats.renderedItems}</b></div>
      <div>Viewport: {stats.viewportStart} - {stats.viewportEnd}</div>
      <div>Scroll: {Math.round(stats.scrollTop)}px</div>
      <div>Container: {stats.containerHeight}px</div>
      <div style={{ marginTop: 8, color: '#888', fontSize: 10 }}>
        {((stats.renderedItems / stats.totalItems) * 100).toFixed(1)}% rendered
      </div>
    </div>
  );
}

// ============================================================================
// 5. PERFORMANCE MONITOR - FPS and render timing
// ============================================================================

/**
 * Hook to monitor scroll performance
 * 
 * Usage:
 *   const fps = useScrollPerformance(parentRef);
 */
export function useScrollPerformance(
  scrollRef: React.RefObject<HTMLElement>
): { fps: number; isScrolling: boolean } {
  const [fps, setFps] = useState(60);
  const [isScrolling, setIsScrolling] = useState(false);
  const frameCount = useRef(0);
  const lastTime = useRef(performance.now());
  const scrollTimeout = useRef<NodeJS.Timeout>();

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;

    let animationId: number;

    const measureFps = () => {
      frameCount.current++;
      const now = performance.now();
      const delta = now - lastTime.current;

      if (delta >= 1000) {
        setFps(Math.round((frameCount.current * 1000) / delta));
        frameCount.current = 0;
        lastTime.current = now;
      }

      animationId = requestAnimationFrame(measureFps);
    };

    const handleScroll = () => {
      setIsScrolling(true);
      
      if (scrollTimeout.current) {
        clearTimeout(scrollTimeout.current);
      }
      
      scrollTimeout.current = setTimeout(() => {
        setIsScrolling(false);
      }, 150);
    };

    element.addEventListener('scroll', handleScroll);
    animationId = requestAnimationFrame(measureFps);

    return () => {
      element.removeEventListener('scroll', handleScroll);
      cancelAnimationFrame(animationId);
      if (scrollTimeout.current) {
        clearTimeout(scrollTimeout.current);
      }
    };
  }, [scrollRef]);

  return { fps, isScrolling };
}

/**
 * FPS display component
 */
export function FpsDisplay({ fps, isScrolling }: { fps: number; isScrolling: boolean }) {
  const color = fps >= 55 ? '#00ff00' : fps >= 30 ? '#ffff00' : '#ff0000';
  
  return (
    <div
      style={{
        position: 'fixed',
        top: 20,
        right: 20,
        background: 'rgba(0,0,0,0.85)',
        color,
        padding: '8px 12px',
        borderRadius: 8,
        fontFamily: 'monospace',
        fontSize: 14,
        fontWeight: 'bold',
        zIndex: 9999,
      }}
    >
      {fps} FPS {isScrolling ? '📜' : ''}
    </div>
  );
}

// ============================================================================
// 6. DOM NODE COUNTER - Verify only visible nodes are in DOM
// ============================================================================

/**
 * Count actual DOM nodes in the virtualized container
 * 
 * Usage:
 *   const nodeCount = useDomNodeCount(parentRef, '.virtual-row');
 */
export function useDomNodeCount(
  containerRef: React.RefObject<HTMLElement>,
  selector: string
): number {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateCount = () => {
      const nodes = container.querySelectorAll(selector);
      setCount(nodes.length);
    };

    // Initial count
    updateCount();

    // Update on scroll
    container.addEventListener('scroll', updateCount);
    
    // Update on DOM changes
    const observer = new MutationObserver(updateCount);
    observer.observe(container, { childList: true, subtree: true });

    return () => {
      container.removeEventListener('scroll', updateCount);
      observer.disconnect();
    };
  }, [containerRef, selector]);

  return count;
}

// ============================================================================
// 7. RENDER HEAT MAP - Visualize which rows render most
// ============================================================================

const renderCounts = new Map<string, number>();

/**
 * Track render frequency per row
 * 
 * Usage in row component:
 *   trackRowRender(item.id);
 */
export function trackRowRender(rowId: string): void {
  const current = renderCounts.get(rowId) || 0;
  renderCounts.set(rowId, current + 1);
}

/**
 * Get render counts for analysis
 */
export function getRenderHeatMap(): Map<string, number> {
  return new Map(renderCounts);
}

/**
 * Reset render tracking
 */
export function resetRenderTracking(): void {
  renderCounts.clear();
}

/**
 * Log render statistics
 */
export function logRenderStats(): void {
  const entries = Array.from(renderCounts.entries());
  const total = entries.reduce((sum, [, count]) => sum + count, 0);
  const avg = total / entries.length || 0;
  const max = Math.max(...entries.map(([, count]) => count), 0);
  
  console.group('📊 Render Statistics');
  console.log(`Total renders: ${total}`);
  console.log(`Unique rows: ${entries.length}`);
  console.log(`Avg renders/row: ${avg.toFixed(2)}`);
  console.log(`Max renders: ${max}`);
  
  // Top 10 most rendered rows
  const sorted = entries.sort((a, b) => b[1] - a[1]).slice(0, 10);
  console.log('Top 10 most rendered:', sorted);
  console.groupEnd();
}

// ============================================================================
// 8. QUICK INTEGRATION EXAMPLE
// ============================================================================

/**
 * Example of integrating diagnostics into VirtualizedTableView:
 * 
 * ```tsx
 * import {
 *   useRenderCount,
 *   useMountLogger,
 *   VirtualStatsPanel,
 *   FpsDisplay,
 *   useScrollPerformance,
 * } from '../utils/virtualScrollDiagnostics';
 * 
 * const ItemRow = memo(function ItemRow({ item, ... }) {
 *   // Add these lines:
 *   useRenderCount(`Row-${item.id}`);
 *   useMountLogger(`Row-${item.id}`);
 *   
 *   return (
 *     <div data-virtual-index={item.id} className="virtual-row-debug">
 *       ...
 *     </div>
 *   );
 * });
 * 
 * export function VirtualizedTableView({ ... }) {
 *   const parentRef = useRef(null);
 *   const { fps, isScrolling } = useScrollPerformance(parentRef);
 *   
 *   return (
 *     <>
 *       <FpsDisplay fps={fps} isScrolling={isScrolling} />
 *       <VirtualStatsPanel stats={{
 *         totalItems: flatRows.length,
 *         renderedItems: rowVirtualizer.getVirtualItems().length,
 *         viewportStart: rowVirtualizer.getVirtualItems()[0]?.index ?? 0,
 *         viewportEnd: rowVirtualizer.getVirtualItems().slice(-1)[0]?.index ?? 0,
 *         scrollTop: parentRef.current?.scrollTop ?? 0,
 *         containerHeight: parentRef.current?.clientHeight ?? 0,
 *       }} />
 *       <div ref={parentRef}>...</div>
 *     </>
 *   );
 * }
 * ```
 */

export default {
  useRenderCount,
  withRenderCount,
  useMountLogger,
  VirtualStatsPanel,
  useScrollPerformance,
  FpsDisplay,
  useDomNodeCount,
  trackRowRender,
  getRenderHeatMap,
  resetRenderTracking,
  logRenderStats,
};
