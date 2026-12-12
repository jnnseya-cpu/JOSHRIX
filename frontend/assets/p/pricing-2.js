(function(){
  var links = (window.JOSHRIX_FOUNDER_LINKS || {});
  document.querySelectorAll('.founder-buy').forEach(function(a){
    var url = links[a.dataset.pass];
    if (url) { a.href = url; a.target = '_blank'; a.rel = 'noopener'; }
  });
})();
