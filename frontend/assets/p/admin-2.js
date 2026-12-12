document.getElementById('btnAdminLock').addEventListener('click', function(){
    try { sessionStorage.removeItem('jx.modKey'); } catch(e){}
    location.reload();
  });