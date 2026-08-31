var marqueeDelay = 20;
var marqueeSpeed = 2;
$(window).load(function() {
	var el = $(".marquee")[0];
	if (el) {
		el.style.left = $(".marquee-container")[0].offsetWidth + "px";
		showMarquee();
	}
}); 
function showMarquee() {
	var marquee = $(".marquee")[0];
	var width = marquee.offsetWidth;
	var left = parseInt(marquee.style.left);
	if (left > -marquee.offsetWidth) marquee.style.left = (left - marqueeSpeed) + "px";
	else marquee.style.left = $(".marquee-container")[0].offsetWidth + "px";
	setTimeout(showMarquee, marqueeDelay);
}