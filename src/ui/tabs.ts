/** Tabs following the WAI-ARIA pattern: click, or arrow keys, Home and End; selecting follows focus. */
export function setupTabs(list: HTMLElement): void {
    const tabs = [...list.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    const select = (chosen: HTMLButtonElement) => {
        for (const tab of tabs) {
            const selected = tab === chosen;
            tab.setAttribute('aria-selected', String(selected));
            tab.tabIndex = selected ? 0 : -1;
            document.getElementById(tab.getAttribute('aria-controls')!)!.hidden = !selected;
        }
    };
    tabs.forEach((tab, index) => {
        tab.addEventListener('click', () => select(tab));
        tab.addEventListener('keydown', event => {
            const target = {
                ArrowRight: tabs[(index + 1) % tabs.length],
                ArrowLeft: tabs[(index + tabs.length - 1) % tabs.length],
                Home: tabs[0],
                End: tabs[tabs.length - 1],
            }[event.key];
            if (!target) return;
            event.preventDefault();
            select(target);
            target.focus();
        });
    });
    if (tabs.length) select(tabs[0]);
}
