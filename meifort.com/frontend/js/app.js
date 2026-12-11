// App JavaScript
document.addEventListener('DOMContentLoaded', () => {
    console.log('MEIFORT Website loaded');
    
    // Check authentication status
    checkAuth();
});

async function checkAuth() {
    try {
        const response = await fetch('/api/user');
        const data = await response.json();
        
        if (data.logged_in) {
            console.log('Logged in as:', data.user.username);
            // Update UI to show logged-in state
            updateUIForLoggedInUser(data.user);
        }
    } catch (error) {
        console.error('Auth check failed:', error);
    }
}

function updateUIForLoggedInUser(user) {
    // Add user greeting or profile link to navigation
    const nav = document.querySelector('nav');
    if (nav && !document.querySelector('.user-greeting')) {
        const greeting = document.createElement('div');
        greeting.className = 'user-greeting text-sm text-text-muted';
        greeting.textContent = `Hallo, ${user.username}`;
        nav.querySelector('.flex.items-center.justify-between').appendChild(greeting);
    }
}

// Login function
async function login(username, password) {
    try {
        const response = await fetch('/api/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ username, password })
        });
        
        const data = await response.json();
        
        if (data.success) {
            window.location.href = '/';
        } else {
            return { success: false, error: data.error };
        }
    } catch (error) {
        return { success: false, error: 'Network error' };
    }
}

// Logout function
async function logout() {
    try {
        await fetch('/api/logout', { method: 'POST' });
        window.location.href = '/';
    } catch (error) {
        console.error('Logout failed:', error);
    }
}
