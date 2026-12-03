/**
 * Hero banner carousel controller with dots, arrows, hover pause, and reduced-motion awareness.
 */
export function initCarousel() {
    const root = document.querySelector('[data-hero-carousel]');
    if (!root) {
        return;
    }

    const track = root.querySelector('[data-carousel-track]');
    const slides = Array.from(root.querySelectorAll('[data-carousel-slide]'));
    const dots = Array.from(root.querySelectorAll('[data-carousel-dot]'));
    const prevBtn = root.querySelector('[data-carousel-prev]');
    const nextBtn = root.querySelector('[data-carousel-next]');

    if (!track || slides.length === 0) {
        return;
    }

    let current = 0;
    let timer = null;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function goTo(index) {
        current = (index + slides.length) % slides.length;
        track.style.transform = `translateX(-${current * 100}%)`;
        dots.forEach((dot, idx) => {
            const active = idx === current;
            dot.classList.toggle('is-active', active);
            dot.setAttribute('aria-current', active ? 'true' : 'false');
        });
    }

    function stopAuto() {
        if (timer) {
            clearInterval(timer);
            timer = null;
        }
    }

    function startAuto() {
        if (reducedMotion || slides.length < 2) {
            return;
        }
        stopAuto();
        timer = setInterval(() => goTo(current + 1), 6500);
    }

    prevBtn?.addEventListener('click', () => {
        goTo(current - 1);
        startAuto();
    });

    nextBtn?.addEventListener('click', () => {
        goTo(current + 1);
        startAuto();
    });

    dots.forEach((dot, idx) => {
        dot.addEventListener('click', () => {
            goTo(idx);
            startAuto();
        });
    });

    root.addEventListener('mouseenter', stopAuto);
    root.addEventListener('mouseleave', startAuto);
    root.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') {
            goTo(current - 1);
        } else if (e.key === 'ArrowRight') {
            goTo(current + 1);
        }
    });

    goTo(0);
    startAuto();
}
