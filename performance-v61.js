/* Planner 5.7: reusable, side-effect-free collection helpers and bounded UI scheduling. */
'use strict';
const PlannerPerf = (() => {
  function groupBy(rows, key) {
    const groups = new Map();
    for (const row of rows) {
      const k = key(row);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(row);
    }
    return groups;
  }
  function byId(rows) { return new Map(rows.map(row => [row.id, row])); }
  function page(rows, index, size) {
    const pages = Math.max(1, Math.ceil(rows.length / size));
    index = Math.max(0, Math.min(index, pages - 1));
    return {pages, index, rows: rows.slice(index * size, (index + 1) * size)};
  }
  function debounce(fn, ms=140) {
    let timer;
    function cancel() { clearTimeout(timer); timer = undefined; }
    function run(...args) { cancel(); timer = setTimeout(() => {timer=undefined;fn(...args);}, ms); }
    run.cancel = cancel;
    return run;
  }
  const timings = Object.create(null);
  function record(label, start) { timings[label] = Math.max(0, performance.now() - start); }
  function metrics() { return {...timings}; }
  return Object.freeze({groupBy, byId, page, debounce, record, metrics});
})();
