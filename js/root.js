// Folder this copy of the panel runs from (installed or downloaded)
window.VK_ROOT = decodeURIComponent(location.pathname).replace(/^\/([A-Za-z]:)/, '$1').replace(/\/[^\/]*$/, '');
new CSInterface().evalScript('$.evalFile(' + JSON.stringify(window.VK_ROOT + '/jsx/host.jsx') + ')');
