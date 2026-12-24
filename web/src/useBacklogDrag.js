import { useRef, useState } from 'react';
import {
  MouseSensor,
  TouchSensor,
  closestCenter,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';

export const ZONES = ['active', 'backlog'];

const zoneOfItem = (item) => (item.status === 'done' ? 'resolved' : item.sprint_id ? 'active' : 'backlog');

const byPosition = (a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at);

/** Open items of one zone, in display order. */
export function zoneItems(items, zone) {
  return items.filter((i) => zoneOfItem(i) === zone).sort(byPosition);
}

/**
 * Drag-to-reorder across the Active and Backlog lists. While dragging, `order` holds the live
 * arrangement so rows move out of the way; after the drop it stays in place until the save lands.
 */
export function useBacklogDrag({ items, visible, onUpdateItem, onReorderItems, onLongPress, onError }) {
  const [activeId, setActiveId] = useState(null);
  const [order, setOrder] = useState(null);
  const touchDragging = useRef(false);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // Press and hold to pick up, so swiping and scrolling still work
    useSensor(TouchSensor, { activationConstraint: { delay: 280, tolerance: 8 } })
  );

  const zoneIn = (arrangement, id) =>
    ZONES.includes(id) ? id : ZONES.find((z) => arrangement[z].includes(id));

  function collisionDetection(args) {
    const hits = pointerWithin(args);
    if (!hits.length) return rectIntersection(args);
    const row = hits.find((h) => !ZONES.includes(h.id));
    if (row) return [row];
    // Over a section's header or footer: target its nearest row
    const zone = hits[0].id;
    const ids = order?.[zone] || [];
    const rows = args.droppableContainers.filter((c) => ids.includes(c.id));
    return rows.length ? closestCenter({ ...args, droppableContainers: rows }) : hits;
  }

  function onDragStart({ active, activatorEvent }) {
    touchDragging.current = activatorEvent?.type === 'touchstart';
    setActiveId(active.id);
    setOrder({ active: visible.active.map((i) => i.id), backlog: visible.backlog.map((i) => i.id) });
  }

  function onDragOver({ active, over }) {
    if (!over) return;
    setOrder((current) => {
      if (!current) return current;
      const from = zoneIn(current, active.id);
      const to = zoneIn(current, over.id);
      if (!to || from === to) return current;
      const target = current[to].filter((id) => id !== active.id);
      let index = target.indexOf(over.id);
      if (index < 0) index = target.length;
      else {
        const rect = active.rect.current.translated;
        if (rect && rect.top + rect.height / 2 > over.rect.top + over.rect.height / 2) index += 1;
      }
      target.splice(index, 0, active.id);
      const next = { ...current, [to]: target };
      if (from) next[from] = current[from].filter((id) => id !== active.id);
      return next;
    });
  }

  function reset() {
    touchDragging.current = false;
    setActiveId(null);
    setOrder(null);
  }

  async function onDragEnd({ active, over, delta, activatorEvent }) {
    const id = active.id;
    const item = items.find((i) => i.id === id);

    // A long press that never moved opens the menu (touch screens have no right click)
    if (activatorEvent?.type === 'touchstart' && Math.hypot(delta.x, delta.y) < 6) {
      const touch = activatorEvent.touches[0];
      reset();
      if (item) onLongPress(item, touch.clientX, touch.clientY);
      return;
    }

    const zone = order && zoneIn(order, id);
    if (!item || !over || !zone) return reset();

    let ids = order[zone];
    const overIndex = ids.indexOf(over.id);
    if (overIndex >= 0) ids = arrayMove(ids, ids.indexOf(id), overIndex);

    const zoneChanged = zone !== zoneOfItem(item);
    const unchanged = !zoneChanged && ids.join() === visible[zone].map((i) => i.id).join();
    if (unchanged) return reset();

    touchDragging.current = false;
    setActiveId(null);
    setOrder({ ...order, [zone]: ids });

    // Slot into the full (unfiltered) list next to the visible neighbour
    const full = zoneItems(items, zone).filter((i) => i.id !== id);
    const at = ids.indexOf(id);
    const prevIndex = full.findIndex((i) => i.id === ids[at - 1]);
    const nextIndex = full.findIndex((i) => i.id === ids[at + 1]);
    const index = prevIndex >= 0 ? prevIndex + 1 : nextIndex >= 0 ? nextIndex : full.length;
    const before = full[index - 1]?.position;
    const after = full[index]?.position;

    let position;
    if (before === undefined) position = after === undefined ? item.position : after - 1000;
    else if (after === undefined) position = before + 1000;
    else position = (before + after) / 2;

    const patch = { position };
    if (zoneChanged) {
      patch.active = zone === 'active';
      if (item.status === 'done') patch.status = 'todo';
    }

    try {
      // Neighbours sharing a position leave no gap to slot into: renumber the whole list
      const noGap = before !== undefined && after !== undefined && !(before < position && position < after);
      if (noGap) {
        if (zoneChanged) await onUpdateItem(id, patch);
        const sprintId = zone === 'backlog' ? null : full[0].sprint_id;
        const list = [...full.slice(0, index), item, ...full.slice(index)];
        await onReorderItems(list.map((i, n) => ({ id: i.id, sprint_id: sprintId, position: (n + 1) * 1000 })));
      } else {
        await onUpdateItem(id, patch);
      }
    } catch (err) {
      onError(err);
    } finally {
      setOrder(null);
    }
  }

  return {
    activeId,
    order,
    touchDragging,
    dndProps: { sensors, collisionDetection, onDragStart, onDragOver, onDragEnd, onDragCancel: reset },
  };
}
