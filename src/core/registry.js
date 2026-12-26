/* Where the parts of the planner enter themselves:

   PAGES.today = { title, render(root, args) }   a page, shown at #/today
   A.name = (el, event) => …                     a click on an element with data-a="name"
   C.name = (el, event) => …                     a change of a field with data-c="name"
   I.name = (el, event) => …                     typing in a field with data-i="name"
   The clicks and changes themselves are caught in ui/events.js. */
const PAGES = {};
const A = {};
const C = {};
const I = {};
