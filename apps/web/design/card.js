// The switch of a screen card: the state, the language, and the snapshot they name.
(() => {
  const { card } = window;
  const root = document.getElementById('card');
  const windowHeight = root.dataset.view === 'phone' ? 640 : 800;
  const [first = '', wanted = 'en'] = decodeURIComponent(location.hash.slice(1)).split('|');
  let at = Math.max(
    card.findIndex(({ state }) => state === first),
    0,
  );
  let lang = wanted;

  const bar = document.createElement('div');
  bar.className = 'bar';
  const select = document.createElement('select');
  select.setAttribute('aria-label', 'state');
  card.forEach(({ state }, index) => select.add(new Option(state, String(index))));
  const view = document.createElement('div');
  view.className = 'view';
  view.style.setProperty('--window', `${windowHeight}px`);

  const button = (text, name, act) => {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = text;
    element.setAttribute('aria-label', name);
    element.addEventListener('click', act);
    return element;
  };
  const step = (by) => () => {
    at = (at + by + card.length) % card.length;
    draw();
  };
  const languages = ['en', 'ru'].map((each) =>
    button(each, each, () => {
      lang = each;
      draw();
    }),
  );

  function draw() {
    select.value = String(at);
    languages.forEach((each) =>
      each.setAttribute('aria-pressed', String(each.textContent === lang)),
    );
    view.innerHTML = card[at][lang];
    view.lang = lang;
  }

  select.addEventListener('change', () => {
    at = Number(select.value);
    draw();
  });
  // A snapshot does nothing: its links and buttons lead nowhere.
  view.addEventListener('click', (event) => event.preventDefault());
  bar.append(
    select,
    button('‹', 'previous state', step(-1)),
    button('›', 'next state', step(1)),
    ...languages,
  );
  root.append(bar, view);
  draw();
})();
