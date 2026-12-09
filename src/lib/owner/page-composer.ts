import type { PageComposition, PageDesignGroup, PageDesignItem } from '../../data/page-compositions';

const boundary = '[data-design-entry], [data-design-section]';

function field(parent: HTMLElement, key: string) {
  return [...parent.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(`[data-design-field="${key}"]`)]
    .find(input => input.closest(boundary) === parent)?.value;
}

function readList(parent: HTMLElement, kind: string) {
  const list = [...parent.querySelectorAll<HTMLElement>(`[data-design-list="${kind}"]`)]
    .find(list => list.closest(boundary) === parent);
  return list ? [...list.children] as HTMLElement[] : [];
}

function readItem(entry: HTMLElement): PageDesignItem {
  const href = field(entry, 'href');
  const label = field(entry, 'label');
  const anchor = field(entry, 'anchor');
  const details = readList(entry, 'details').map(detail => ({ label: field(detail, 'label') ?? '', value: field(detail, 'value') ?? '' }));
  const placements = [...entry.querySelectorAll<HTMLInputElement>('[data-design-placement]')];
  return {
    title: field(entry, 'title') ?? '',
    description: field(entry, 'description') ?? '',
    ...(href ? { href } : {}),
    ...(label === undefined ? {} : { label }),
    ...(anchor ? { anchor } : {}),
    ...(details.length ? { details } : {}),
    ...(placements.length ? { references: placements.filter(input => input.checked).map(input => input.value) } : {}),
  };
}

function readGroup(entry: HTMLElement): PageDesignGroup {
  const description = field(entry, 'description');
  const anchor = field(entry, 'anchor');
  return {
    title: field(entry, 'title') ?? '',
    ...(description === undefined ? {} : { description }),
    ...(anchor ? { anchor } : {}),
    items: readList(entry, 'items').map(readItem),
  };
}

export function collectPageComposition(root: HTMLElement): PageComposition {
  const sections = [...root.querySelectorAll<HTMLElement>('[data-design-section]')];
  return { sections: sections.map(entry => ({
    id: entry.dataset.designSection ?? '',
    visible: entry.querySelector<HTMLInputElement>('[data-design-visible]')?.checked ?? true,
    heading: field(entry, 'heading') ?? '',
    description: field(entry, 'description') ?? '',
    buttons: readList(entry, 'buttons').map(button => ({ label: field(button, 'label') ?? '', href: field(button, 'href') ?? '' })),
    items: readList(entry, 'items').map(readItem),
    groups: readList(entry, 'groups').map(readGroup),
    references: (field(entry, 'references') ?? '').split(/\r?\n/).map(path => path.trim()).filter(Boolean),
  })) };
}

export function bindPageComposition(root: HTMLElement, dirty: () => void) {
  const sections = root.querySelector<HTMLElement>('[data-design-sections]')!;
  const isLocked = (entry: Element | null) => (entry as HTMLElement | null)?.dataset.locked === 'true';

  function setDisabled(entry: HTMLElement, name: string, disabled: boolean) {
    const button = [...entry.querySelectorAll<HTMLButtonElement>(`[data-design-action="${name}"]`)]
      .find(button => button.closest(boundary) === entry);
    if (button) button.disabled = disabled;
  }

  function refresh() {
    for (const entry of sections.children as HTMLCollectionOf<HTMLElement>) {
      const previous = entry.previousElementSibling;
      setDisabled(entry, 'section-up', !previous || isLocked(previous));
      setDisabled(entry, 'section-down', !entry.nextElementSibling);
      const checkbox = entry.querySelector<HTMLInputElement>('[data-design-visible]');
      const hidden = entry.querySelector<HTMLElement>('[data-visibility-status]');
      if (checkbox && hidden) hidden.hidden = checkbox.checked;
    }
    for (const collection of root.querySelectorAll<HTMLElement>('[data-design-collection]')) {
      const list = collection.querySelector<HTMLElement>(':scope > [data-design-list]')!;
      const add = collection.querySelector<HTMLButtonElement>(':scope > [data-design-add]')!;
      add.disabled = list.childElementCount >= Number(collection.dataset.max);
      for (const entry of list.children as HTMLCollectionOf<HTMLElement>) {
        setDisabled(entry, 'up', !entry.previousElementSibling);
        setDisabled(entry, 'down', !entry.nextElementSibling);
      }
    }
  }

  root.addEventListener('click', event => {
    const target = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-design-action], [data-design-add]');
    if (!target || target.disabled) return;
    if (target.hasAttribute('data-design-add')) {
      const collection = target.closest<HTMLElement>('[data-design-collection]')!;
      const list = collection.querySelector<HTMLElement>(':scope > [data-design-list]')!;
      const template = collection.querySelector<HTMLTemplateElement>(':scope > template')!;
      if (list.childElementCount >= Number(collection.dataset.max)) return;
      list.appendChild(template.content.cloneNode(true));
      list.lastElementChild?.querySelector<HTMLElement>('input,textarea,button')?.focus();
    } else {
      const entry = target.closest<HTMLElement>(boundary)!;
      const container = entry.parentElement!;
      const action = target.dataset.designAction;
      if (action === 'remove') {
        const focus = entry.nextElementSibling?.querySelector<HTMLElement>('input,textarea') ??
          container.parentElement?.querySelector<HTMLElement>(':scope > [data-design-add]');
        entry.remove();
        // Removing a row can make its collection's add control available again.
        refresh();
        focus?.focus();
      } else {
        const up = action === 'up' || action === 'section-up';
        const neighbour = up ? entry.previousElementSibling : entry.nextElementSibling;
        if (!neighbour || isLocked(entry) || isLocked(neighbour)) return;
        if (up) container.insertBefore(entry, neighbour);
        else container.insertBefore(neighbour, entry);
        refresh();
        if (!target.disabled) target.focus();
        else entry.querySelector<HTMLElement>('summary, legend + label input, textarea')?.focus();
      }
    }
    refresh();
    dirty();
  });
  root.addEventListener('change', refresh);
  refresh();
}
