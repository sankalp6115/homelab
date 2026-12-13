import { useCallback, useEffect, useRef } from 'react';

function offsetWithin(element, container, key) {
    let offset = 0;
    for (let node = element; node && node !== container; node = node.offsetParent) {
        offset += node[key];
    }
    return offset;
}

export function useSongHoverHighlight() {
    const containerRef = useRef(null);
    const highlightRef = useRef(null);
    const pointerRef = useRef(null);
    const rowRef = useRef(null);

    const updateHighlight = useCallback((target) => {
        const container = containerRef.current;
        const highlight = highlightRef.current;
        if (!container || !highlight) return;

        const row = target?.closest?.('tr[data-song-id]');
        const table = row?.closest('.song-table');
        if (!table || !container.contains(table)) {
            rowRef.current = null;
            highlight.style.opacity = '0';
            return;
        }

        if (rowRef.current === row) return;
        rowRef.current = row;
        Object.assign(highlight.style, {
            top: `${offsetWithin(row, container, 'offsetTop')}px`,
            left: `${offsetWithin(table, container, 'offsetLeft')}px`,
            width: `${table.offsetWidth}px`,
            height: `${row.offsetHeight}px`,
            opacity: '1',
        });
    }, []);

    useEffect(() => {
        let frame = null;
        const handleScroll = () => {
            if (!pointerRef.current || frame !== null) return;
            frame = requestAnimationFrame(() => {
                frame = null;
                const pointer = pointerRef.current;
                if (pointer) updateHighlight(document.elementFromPoint(pointer.x, pointer.y));
            });
        };

        // Capture scrolls from the page or any nested list scroller.
        window.addEventListener('scroll', handleScroll, { capture: true, passive: true });
        return () => {
            window.removeEventListener('scroll', handleScroll, true);
            if (frame !== null) cancelAnimationFrame(frame);
        };
    }, [updateHighlight]);

    const onPointerMove = (event) => {
        if (event.pointerType === 'touch') return;
        pointerRef.current = { x: event.clientX, y: event.clientY };
        updateHighlight(event.target);
    };

    const onPointerLeave = () => {
        pointerRef.current = null;
        updateHighlight(null);
    };

    return { containerRef, highlightRef, onPointerMove, onPointerLeave };
}
