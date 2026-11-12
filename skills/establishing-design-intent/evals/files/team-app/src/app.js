const routes = {
  "/projects": () => "<h1>Projects</h1>",
  "/tasks": () => "<h1>Tasks</h1>",
  "/account": () => "<h1>Account</h1><p>Name, email, password.</p>",
};
document.querySelector("#app").innerHTML = (routes[location.pathname] || routes["/projects"])();
