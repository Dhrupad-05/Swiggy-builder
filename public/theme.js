// Apply the saved palette before the first paint, independently of account state.
if (localStorage.getItem("campusTheme") === "light") {
  document.documentElement.dataset.theme = "light";
}
