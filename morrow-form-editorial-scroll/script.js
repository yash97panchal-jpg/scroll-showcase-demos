const countEl=document.querySelector("#count"),toast=document.querySelector("#toast");let count=0;
function notify(message){toast.textContent=message;toast.classList.add("show");clearTimeout(notify.timer);notify.timer=setTimeout(()=>toast.classList.remove("show"),2300)}
document.querySelectorAll(".add").forEach(button=>button.addEventListener("click",()=>{count++;countEl.textContent=count;notify(button.dataset.product+" added to your concept bag.")}));
document.querySelector("#bag").addEventListener("click",()=>notify(count?`Your concept bag contains ${count} item(s). Checkout is a demo.`:"Your concept bag is empty."));
document.querySelectorAll(".filter").forEach(button=>button.addEventListener("click",()=>{document.querySelectorAll(".filter").forEach(b=>b.classList.remove("active"));button.classList.add("active");const kind=button.dataset.filter;document.querySelectorAll(".card").forEach(card=>card.classList.toggle("hidden",kind!=="all"&&card.dataset.kind!==kind))}));
const modal=document.querySelector("#modal"),modalTitle=document.querySelector("#modalTitle");let selected="Citrus Orbit";
document.querySelectorAll(".quick").forEach(button=>button.addEventListener("click",()=>{selected=button.dataset.name;modalTitle.textContent=selected;modal.classList.add("open");modal.setAttribute("aria-hidden","false")}));
function closeModal(){modal.classList.remove("open");modal.setAttribute("aria-hidden","true")}
document.querySelector("#close").addEventListener("click",closeModal);modal.addEventListener("click",e=>{if(e.target===modal)closeModal()});document.addEventListener("keydown",e=>{if(e.key==="Escape")closeModal()});
document.querySelector("#modalAdd").addEventListener("click",()=>{count++;countEl.textContent=count;closeModal();notify(selected+" added to your concept bag.")});
document.querySelector("#hamb").addEventListener("click",()=>document.querySelector(".header").classList.toggle("open"));
document.querySelector("#newsletter").addEventListener("submit",e=>{e.preventDefault();document.querySelector("#formNote").textContent="Thanks — this demo form is not connected to an email service.";e.target.reset()});
const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add("in-view");observer.unobserve(entry.target)}}),{threshold:.12});
document.querySelectorAll(".hero-text,.hero-image,.intro,.card,.quote,.process-copy,.newsletter").forEach(el=>{el.classList.add("reveal");observer.observe(el)});
