// Import the functions you need from the SDKs you need
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-app.js";
import { 
    getAuth, 
    GoogleAuthProvider, 
    GithubAuthProvider,
    signInWithPopup, 
    onAuthStateChanged, 
    signOut,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword
} from "https://www.gstatic.com/firebasejs/9.15.0/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc, onSnapshot, collection, addDoc, query, getDocs, deleteDoc, updateDoc, where } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-storage.js";

// --- IMPORTANT CONFIGURATION ---
const GEMINI_API_KEY = "AIzaSyAEqEA-klIXpdtnA4X9JznwMKeqdra4QzWWs";
const ADMIN_UID = "KifF3lbo3YfJHtqJKPEtjQotGAw2"; // <-- Replace with your actual Firebase User ID

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyCZj2agO33KA3H6cRTaqYQMELuovJA0V7w",
  authDomain: "profileforge-e3912.firebaseapp.com",
  projectId: "profileforge-e3912",
  storageBucket: "profileforge-e3912.appspot.com",
  messagingSenderId: "842626866609",
  appId: "1:842626866609:web:0ec873e1b02cec2af17190",
  measurementId: "G-3TNM0B2RWD"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);
const googleProvider = new GoogleAuthProvider();
const githubProvider = new GithubAuthProvider();
let currentUserId = null;
let router = () => {};

/**
 * ----------------------------------------------------------------
 * PUBLIC PROFILE VIEWER (Runs on index.html)
 * ----------------------------------------------------------------
 */
async function showPublicProfile(publicUserId) {
    const mainContent = document.getElementById('main-content');
    if (!mainContent) return;

    document.body.classList.add('public-profile-body');
    mainContent.innerHTML = `<div class="p-8 text-center"><div class="spinner inline-block"></div><p class="mt-4">Loading Profile...</p></div>`;

    try {
        const userDocRef = doc(db, "users", publicUserId);
        const userDocSnap = await getDoc(userDocRef);

        if (!userDocSnap.exists()) {
            mainContent.innerHTML = `<div class="p-8 text-center text-red-500"><h2>Profile Not Found</h2><p>This user does not exist or has not set up a profile.</p></div>`;
            return;
        }

        const userData = userDocSnap.data();
        const profile = userData.profile || {};
        
        // Fetch all sub-collections
        const collectionsToFetch = ['education', 'experience', 'skills', 'projects', 'certifications'];
        const [education, experience, skills, projects, certifications] = await Promise.all(
            collectionsToFetch.map(c => getDocs(query(collection(db, `users/${publicUserId}/${c}`))).then(snap => snap.docs.map(d => d.data())))
        );

        const skillsByCategory = skills.reduce((acc, skill) => {
            const category = skill.category || 'Technical Skills';
            if (!acc[category]) acc[category] = [];
            acc[category].push(skill);
            return acc;
        }, {});

        let publicHtml = `
            <div class="public-profile-container">
                <header class="public-profile-header" style="background-color: ${profile.themeColor || '#8B5CF6'}; color: white;">
                    <img src="${profile.photoURL || 'https://placehold.co/128x128/ffffff/333333?text=User'}" class="w-32 h-32 rounded-full mx-auto mb-4 border-4 border-white/50 object-cover">
                    <h1 class="text-4xl font-bold font-heading">${profile.firstName || ''} ${profile.lastName || ''}</h1>
                    <p class="text-xl mt-1 opacity-90">${profile.headline || ''}</p>
                    <div class="flex justify-center flex-wrap gap-x-6 gap-y-2 text-sm mt-4 opacity-80">
                        ${profile.location ? `<span><i class="fas fa-map-marker-alt mr-2"></i>${profile.location}</span>` : ''}
                        ${profile.email ? `<span><i class="fas fa-envelope mr-2"></i>${profile.email}</span>` : ''}
                        ${profile.website ? `<span><a href="${profile.website}" target="_blank" class="hover:underline"><i class="fas fa-globe mr-2"></i>Website</a></span>` : ''}
                    </div>
                </header>
                <main>
                    <section class="public-section"><p>${profile.bio || 'No biography provided.'}</p></section>
        `;

        if (experience.length > 0) {
            publicHtml += `<section class="public-section">
                <h2 class="public-section-title">Work Experience</h2>
                <div class="space-y-6">
                ${experience.map(exp => `
                    <div>
                        <h3 class="font-bold text-lg">${exp.title}</h3>
                        <p class="font-semibold text-gray-700">${exp.company} | ${exp.employmentType}</p>
                        <p class="text-sm text-gray-500">${exp.startDate} - ${exp.isCurrent ? 'Present' : exp.endDate} | ${exp.location}</p>
                        <ul class="mt-2 space-y-1 list-disc pl-5 text-gray-700 text-sm">
                            ${(exp.description || '').split('-').filter(s => s.trim()).map(line => `<li>${line.trim()}</li>`).join('')}
                        </ul>
                    </div>
                `).join('')}
                </div>
            </section>`;
        }
        
        if (education.length > 0) {
             publicHtml += `<section class="public-section">
                <h2 class="public-section-title">Education</h2>
                <div class="space-y-4">
                ${education.map(edu => `
                    <div>
                        <h3 class="font-bold text-lg">${edu.institution}</h3>
                        <p class="font-semibold text-gray-700">${edu.degree}, ${edu.fieldOfStudy}</p>
                        <p class="text-sm text-gray-500">${edu.startDate} - ${edu.endDate || 'Present'}</p>
                        ${edu.grade ? `<p class="text-sm text-gray-600 mt-1">Grade: ${edu.grade}</p>` : ''}
                    </div>
                `).join('')}
                </div>
            </section>`;
        }

        if (skills.length > 0) {
            publicHtml += `<section class="public-section">
                <h2 class="public-section-title">Skills</h2>
                <div class="space-y-4">
                ${Object.keys(skillsByCategory).map(category => `
                    <div>
                        <h3 class="font-semibold text-md text-gray-800">${category}</h3>
                        <div class="flex flex-wrap gap-2 mt-2">
                            ${skillsByCategory[category].map(skill => `<span class="bg-gray-200 text-gray-800 text-sm font-medium px-3 py-1 rounded-full">${skill.name}</span>`).join('')}
                        </div>
                    </div>
                `).join('')}
                </div>
            </section>`;
        }

        if (projects.length > 0) {
             publicHtml += `<section class="public-section">
                <h2 class="public-section-title">Projects</h2>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                ${projects.map(p => `
                    <div class="border rounded-lg p-4 flex flex-col">
                        <h3 class="font-bold text-lg">${p.name}</h3>
                        <p class="text-sm text-gray-500 mb-2">${p.startDate} - ${p.isCurrent ? 'Present' : p.endDate}</p>
                        <p class="text-gray-700 flex-grow mb-3">${p.description}</p>
                        ${p.url ? `<a href="${p.url}" target="_blank" class="font-semibold text-sm self-start" style="color: ${profile.themeColor || '#8B5CF6'};">View Project <i class="fas fa-arrow-right ml-1"></i></a>` : ''}
                    </div>
                `).join('')}
                </div>
            </section>`;
        }
        
        publicHtml += `</main></div>`;
        mainContent.innerHTML = publicHtml;
    } catch (error) {
        console.error("Error loading public profile:", error);
        mainContent.innerHTML = `<div class="p-8 text-center text-red-500"><h2>Error</h2><p>Could not load this profile.</p></div>`;
    }
}


/**
 * ----------------------------------------------------------------
 * AUTHENTICATION (Global and Login Page)
 * ----------------------------------------------------------------
 */
document.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const publicUserId = urlParams.get('user');
    if (publicUserId && window.location.pathname.includes('index.html')) {
        showPublicProfile(publicUserId);
    }
});


// --- LOGIN/SIGNUP PAGE LOGIC ---
const authCard = document.getElementById('auth-card');
if (authCard) {
    const googleBtn = document.getElementById('google-signin-btn');
    const githubBtn = document.getElementById('github-signin-btn');
    const emailForm = document.getElementById('email-form');
    const emailAuthBtn = document.getElementById('email-auth-btn');
    const nameFields = document.getElementById('name-field-container');
    const authTitle = document.getElementById('auth-title');
    const authSubtitle = document.getElementById('auth-subtitle');
    const authModeToggle = document.getElementById('auth-mode-toggle');
    const authModeMessage = document.getElementById('auth-mode-message');
    const formError = document.getElementById('form-error');

    let isSignUp = false;

    function updateAuthView() {
        if (isSignUp) {
            authTitle.textContent = 'Create an Account';
            authSubtitle.textContent = 'Join ProfileForge today.';
            nameFields.classList.remove('hidden');
            emailAuthBtn.textContent = 'Sign Up with Email';
            authModeMessage.textContent = 'Already have an account?';
            authModeToggle.textContent = 'Sign In';
        } else {
            authTitle.textContent = 'Get Started';
            authSubtitle.textContent = 'Create an account or sign in.';
            nameFields.classList.add('hidden');
            emailAuthBtn.textContent = 'Continue with Email';
            authModeMessage.textContent = "Don't have an account?";
            authModeToggle.textContent = 'Sign Up';
        }
        formError.textContent = '';
    }

    authModeToggle.addEventListener('click', (e) => {
        e.preventDefault();
        isSignUp = !isSignUp;
        updateAuthView();
    });

    const handleSocialSignIn = (user) => {
        const userDocRef = doc(db, "users", user.uid);
        getDoc(userDocRef).then(docSnap => {
            if (!docSnap.exists()) {
                const nameParts = user.displayName?.split(' ') || ['User'];
                setDoc(userDocRef, {
                    profile: {
                        firstName: nameParts[0],
                        lastName: nameParts.slice(1).join(' ') || '',
                        email: user.email,
                        photoURL: user.photoURL
                    },
                    createdAt: new Date()
                });
            }
        });
        window.location.href = 'app.html#dashboard';
    };

    googleBtn.addEventListener('click', () => {
        signInWithPopup(auth, googleProvider)
            .then((result) => handleSocialSignIn(result.user))
            .catch((error) => formError.textContent = error.message);
    });

    githubBtn.addEventListener('click', () => {
        signInWithPopup(auth, githubProvider)
            .then((result) => handleSocialSignIn(result.user))
            .catch((error) => formError.textContent = error.message);
    });

    emailForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const email = emailForm.email.value;
        const password = emailForm.password.value;
        formError.textContent = '';

        if (isSignUp) {
            const firstName = emailForm.firstName.value;
            const lastName = emailForm.lastName.value;
            if (!firstName || !lastName) {
                formError.textContent = 'Please enter your first and last name.';
                return;
            }

            createUserWithEmailAndPassword(auth, email, password)
                .then((userCredential) => {
                    const user = userCredential.user;
                    const userDocRef = doc(db, "users", user.uid);
                    setDoc(userDocRef, {
                        profile: { firstName, lastName, email },
                        createdAt: new Date()
                    }).then(() => {
                        window.location.href = 'app.html#dashboard';
                    });
                })
                .catch((error) => {
                    if (error.code === 'auth/email-already-in-use') {
                        formError.textContent = 'Email already in use. Try signing in.';
                    } else {
                        formError.textContent = error.message;
                    }
                });
        } else {
            signInWithEmailAndPassword(auth, email, password)
                .then(() => {
                    window.location.href = 'app.html#dashboard';
                })
                .catch(() => {
                    formError.textContent = "Invalid email or password.";
                });
        }
    });
}


// --- GLOBAL AUTH STATE LISTENER ---
onAuthStateChanged(auth, (user) => {
    const currentPage = window.location.pathname.split('/').pop();
    const urlParams = new URLSearchParams(window.location.search);
    const publicUserId = urlParams.get('user');

    // If viewing a public profile, don't redirect
    if (publicUserId && (currentPage === 'index.html' || currentPage === '')) {
        return;
    }

    if (user) {
        currentUserId = user.uid;
        if (['login.html', 'index.html', ''].includes(currentPage)) {
            window.location.href = 'app.html#dashboard';
        } else {
            router();
        }
    } else {
        currentUserId = null;
        if (currentPage === 'app.html') {
            window.location.href = 'login.html';
        }
    }
});

/**
 * ----------------------------------------------------------------
 * APP-SPECIFIC LOGIC (Router, Modals, Pages)
 * ----------------------------------------------------------------
 */
const appContentWrapper = document.getElementById('app-content-wrapper');

if (appContentWrapper) {
    const mainNav = document.getElementById('main-nav');
    const logoutBtn = document.getElementById('logout-btn');

    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            signOut(auth).then(() => {
                currentUserId = null;
                window.location.href = 'index.html';
            }).catch((error) => console.error("Sign out error:", error));
        });
    }

    const pageConfigs = {
        education: {
            collectionName: 'education', title: 'Education',
            fields: [
                { name: 'institution', label: 'School / University', placeholder: 'e.g., Boston University', grid: 'col-span-2' },
                { name: 'degree', label: 'Degree', placeholder: 'e.g., Bachelor of Science', grid: 'col-span-2' },
                { name: 'fieldOfStudy', label: 'Field of Study', placeholder: 'e.g., Computer Science' },
                { name: 'grade', label: 'Grade', placeholder: 'e.g., 3.8/4.0 GPA' },
                { name: 'startDate', label: 'Start Date', type: 'date' },
                { name: 'endDate', label: 'End Date', type: 'date' },
                { name: 'description', label: 'Description (Activities, societies)', type: 'textarea', grid: 'col-span-2' },
            ],
            render: (item) => `<h3 class="font-bold text-lg">${item.institution}</h3><p class="text-gray-600">${item.degree}, ${item.fieldOfStudy} (${item.startDate} - ${item.endDate || 'Present'})</p><p class="text-sm text-gray-500 mt-1">${item.grade || ''}</p><p class="mt-2 text-gray-700">${(item.description || '').replace(/\n/g, '<br>')}</p>`
        },
        experience: {
            collectionName: 'experience', title: 'Experience',
            fields: [
                { name: 'title', label: 'Title', placeholder: 'e.g., Software Engineer' }, 
                { name: 'employmentType', label: 'Employment Type', type: 'select', options: ['Full-time', 'Part-time', 'Internship', 'Freelance', 'Contract', 'Self-employed', 'Apprenticeship'] },
                { name: 'company', label: 'Company', placeholder: 'e.g., Google', grid: 'col-span-2' },
                { name: 'location', label: 'Location', placeholder: 'e.g., Mountain View, CA' },
                { name: 'isCurrent', label: 'I am currently working in this role', type: 'checkbox', grid: 'col-span-2' },
                { name: 'startDate', label: 'Start Date', type: 'date' },
                { name: 'endDate', label: 'End Date', type: 'date' },
                { name: 'description', label: 'Description (use "-" for bullet points)', type: 'textarea', grid: 'col-span-2' },
            ],
            render: (item) => `<h3 class="font-bold text-lg">${item.title} at ${item.company}</h3><p class="text-gray-500 text-sm">${item.startDate} - ${item.isCurrent ? 'Present' : item.endDate} | ${item.location} | ${item.employmentType}</p><ul class="mt-2 space-y-1 list-disc pl-5 text-gray-700">${(item.description || '').split('-').filter(s => s.trim()).map(line => `<li>${line.trim()}</li>`).join('')}</ul>`
        },
        projects: {
            collectionName: 'projects', title: 'Project',
            fields: [
                { name: 'name', label: 'Project Name', grid: 'col-span-2' },
                { name: 'isCurrent', label: 'I am currently working on this project', type: 'checkbox', grid: 'col-span-2' },
                { name: 'startDate', label: 'Start Date', type: 'date' },
                { name: 'endDate', label: 'End Date', type: 'date' },
                { name: 'contributors', label: 'Contributors / Team', placeholder: 'e.g., Jane Doe, John Smith' },
                { name: 'url', label: 'Project URL' },
                { name: 'description', label: 'Description', type: 'textarea', grid: 'col-span-2' }
            ],
            render: (item, color) => `<div class="bg-white rounded-2xl shadow-lg h-full flex flex-col overflow-hidden"><div class="h-32 ${color} flex items-center justify-center p-4"><h2 class="text-2xl text-center font-bold text-white">${item.name}</h2></div><div class="p-6 flex-grow flex flex-col"><p class="text-xs uppercase font-semibold text-gray-500">${item.startDate} - ${item.isCurrent ? 'Present' : item.endDate}</p><p class="text-gray-600 flex-grow my-2">${item.description}</p><a href="${item.url}" target="_blank" class="font-semibold text-purple-600 self-start">View Project &rarr;</a></div></div>`
        },
        certifications: {
            collectionName: 'certifications', title: 'Certification',
            fields: [ 
                { name: 'name', label: 'Certification Name', grid: 'col-span-2' }, 
                { name: 'issuer', label: 'Issuing Organization', grid: 'col-span-2' }, 
                { name: 'issueDate', label: 'Issue Date', type: 'date' },
                { name: 'expirationDate', label: 'Expiration Date', type: 'date' },
                { name: 'doesExpire', label: 'This credential does not expire', type: 'checkbox', grid: 'col-span-2' },
                { name: 'credentialId', label: 'Credential ID' },
                { name: 'credentialUrl', label: 'Credential URL', type: 'url' },
            ],
            render: (item) => {
                const certName = item.credentialUrl ? `<a href="${item.credentialUrl}" target="_blank" class="hover:underline">${item.name}</a>` : item.name;
                const showCredentialLink = item.credentialUrl ? `<a href="${item.credentialUrl}" target="_blank" class="text-sm font-semibold text-purple-600">Show Credential <i class="fas fa-external-link-alt ml-1"></i></a>` : '';
                return `<div class="flex-grow"><h3 class="font-bold text-lg">${certName}</h3><p class="text-gray-600">${item.issuer} - Issued ${item.issueDate}</p>${showCredentialLink}</div>`;
            }
        },
        skills: {
            collectionName: 'skills', title: 'Skill',
            fields: [
                { name: 'name', label: 'Skill Name', placeholder: 'e.g., JavaScript' },
                { name: 'category', label: 'Category', placeholder: 'e.g., Programming Languages' },
                { name: 'level', label: 'Proficiency (1-100)', type: 'number', placeholder: 'e.g., 90' }
            ]
        }
    };
    
    const pageInitializers = {
        'dashboard': initializeDashboard, 'profile': initializeProfile, 'education': () => setupCRUDPage('education'),
        'experience': () => setupCRUDPage('experience'), 'skills': initializeSkills, 'projects': () => setupCRUDPage('projects'),
        'achievements': initializeAchievements, 'integrations': initializeIntegrations, 'resume': initializeResumeBuilder,
        'analyzer': initializeAnalyzer, 'admin': initializeAdmin,
    };
    
    router = function() {
        if (!currentUserId) return;

        const adminNavLink = document.getElementById('admin-nav-link');
        if(adminNavLink) {
            adminNavLink.classList.toggle('hidden', currentUserId !== ADMIN_UID);
        }

        let hash = window.location.hash.substring(1) || 'dashboard';
        
        if (hash === 'admin' && currentUserId !== ADMIN_UID) {
            hash = 'dashboard'; window.location.hash = hash;
        }
    
        if (!pageInitializers[hash]) {
            hash = 'dashboard'; window.location.hash = hash;
        }
        
        const template = document.getElementById(`${hash}-template`);
        if (template) {
            appContentWrapper.innerHTML = template.innerHTML;
            try {
                pageInitializers[hash]();
            } catch (e) {
                console.error(`Error initializing page: ${hash}`, e);
                appContentWrapper.innerHTML = `<div class="p-8 text-center text-red-500"><h2>Error</h2><p>Could not load page.</p></div>`;
            }
        } else {
            console.error(`Template not found: ${hash}`);
            appContentWrapper.innerHTML = `<div class="p-8 text-center"><h2>Page Not Found</h2></div>`;
        }
        
        mainNav.querySelectorAll('a').forEach(link => {
            link.classList.toggle('active', link.getAttribute('href') === `#${hash}`);
        });
    }
    
    window.addEventListener('hashchange', router);
    document.addEventListener('DOMContentLoaded', () => { if (currentUserId) router(); });


    function openGenericModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) modal.classList.add('modal-visible');
    }
    function closeGenericModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) modal.classList.remove('modal-visible');
    }

    const genericModal = document.getElementById('generic-modal');
    const modalTitle = document.getElementById('modal-title');
    const modalForm = document.getElementById('modal-form');
    const enhanceAiBtn = document.getElementById('enhance-ai-btn');
    let currentCrudHandler = null, currentAiHandler = null, currentModalConfig = null;
    
    function openCrudModal(title, fields, data = {}, aiHandler = null) {
        currentModalConfig = { fields };
        modalTitle.textContent = title;
        modalForm.innerHTML = '';
        modalForm.className = 'grid grid-cols-2 gap-x-6 gap-y-4';
        
        const idField = document.createElement('input');
        idField.type = 'hidden'; idField.name = 'id'; idField.value = data.id || '';
        modalForm.appendChild(idField);
    
        fields.forEach(field => {
            let fieldWrapper = document.createElement('div');
            fieldWrapper.className = field.grid || 'col-span-1';
            let fieldHtml = `<label class="form-label">${field.label}</label>`;

            if (field.type === 'textarea') fieldHtml += `<textarea name="${field.name}" placeholder="${field.placeholder || ''}" class="form-input"></textarea>`;
            else if (field.type === 'select') fieldHtml += `<select name="${field.name}" class="form-input">${field.options.map(opt => `<option value="${opt}">${opt}</option>`).join('')}</select>`;
            else if (field.type === 'checkbox') {
                 fieldWrapper.className += ' flex items-center gap-2 mt-2';
                 fieldHtml = `<input type="checkbox" name="${field.name}" value="true" class="form-checkbox"><label class="form-label font-normal">${field.label}</label>`;
            } else fieldHtml += `<input type="${field.type || 'text'}" name="${field.name}" placeholder="${field.placeholder || ''}" class="form-input">`;

            fieldWrapper.innerHTML = fieldHtml;
            modalForm.appendChild(fieldWrapper);
        });
    
         for (const key in data) {
            if (modalForm.elements[key]) {
                 if(modalForm.elements[key].type === 'checkbox') modalForm.elements[key].checked = data[key] === true || data[key] === 'true';
                 else modalForm.elements[key].value = data[key];
            }
        }
        
        if(modalForm.elements['isCurrent']) {
            const endDateInput = modalForm.elements['endDate'];
            modalForm.elements['isCurrent'].onchange = (e) => { endDateInput.disabled = e.target.checked; if(e.target.checked) endDateInput.value = ''; };
            endDateInput.disabled = modalForm.elements['isCurrent'].checked;
        }
        if(modalForm.elements['doesExpire']) {
            const expDateInput = modalForm.elements['expirationDate'];
            modalForm.elements['doesExpire'].onchange = (e) => { expDateInput.disabled = e.target.checked; if(e.target.checked) expDateInput.value = ''; };
            expDateInput.disabled = modalForm.elements['doesExpire'].checked;
        }

        currentAiHandler = aiHandler;
        enhanceAiBtn.style.display = aiHandler ? 'flex' : 'none';
    
        openGenericModal('generic-modal');
    }
    
    document.querySelector('#generic-modal .modal-close-btn').addEventListener('click', () => closeGenericModal('generic-modal'));
    document.getElementById('modal-cancel-btn').addEventListener('click', () => closeGenericModal('generic-modal'));
    
    document.getElementById('modal-save-btn').addEventListener('click', () => {
        if (currentCrudHandler && currentModalConfig) {
            const formData = new FormData(modalForm);
            const data = {};
            for (const [key, value] of formData.entries()) data[key] = value;
            currentModalConfig.fields.forEach(field => {
                if (field.type === 'checkbox') data[field.name] = modalForm.elements[field.name]?.checked || false;
            });
            currentCrudHandler(data);
        }
    });

    enhanceAiBtn.addEventListener('click', () => { if (currentAiHandler) currentAiHandler(); });
    
    function setupCRUDPage(pageKey) {
        if (!currentUserId) return;
        const config = pageConfigs[pageKey];
        const container = document.getElementById(`${pageKey}-container`);
        const addBtn = document.getElementById(`add-${pageKey}-btn`) || document.getElementById(`add-certifications-btn`);
        const collectionRef = collection(db, `users/${currentUserId}/${config.collectionName}`);
    
        if (!container || !addBtn) return;
    
        const projectColors = ['bg-purple-500', 'bg-orange-500', 'bg-teal-500', 'bg-red-500'];
    
        onSnapshot(query(collectionRef), (snapshot) => {
            container.innerHTML = snapshot.empty 
                ? `<div class="col-span-full border-2 border-dashed border-gray-300 rounded-2xl p-12 text-center text-gray-500">No ${config.title.toLowerCase()} items added.</div>`
                : snapshot.docs.map((doc, i) => {
                    const item = doc.data();
                    const renderContent = config.render(item, projectColors[i % projectColors.length]);
                    const itemClasses = pageKey === 'projects' ? '' : 'bg-white p-6 rounded-2xl shadow-lg flex items-start';
                    const buttonContainerClass = pageKey === 'projects' ? 'absolute top-4 right-4 flex flex-col gap-2' : 'flex gap-2 ml-auto';
                    const buttonClass = pageKey === 'projects' ? 'text-white p-2 rounded-full bg-black/20 hover:bg-black/40' : 'text-gray-400 hover:text-purple-600';
    
                    return `<div class="${itemClasses} relative" data-id="${doc.id}">
                        <div class="flex-grow">${renderContent}</div>
                        <div class="${buttonContainerClass}">
                            <button class="${buttonClass} edit-btn"><i class="fas fa-pen"></i></button>
                            <button class="${buttonClass.replace('hover:text-purple-600', 'hover:text-red-600')} delete-btn"><i class="fas fa-trash"></i></button>
                        </div>
                    </div>`;
                }).join('');
        });
    
        addBtn.onclick = () => {
            currentCrudHandler = async (data) => { delete data.id; await addDoc(collectionRef, data); closeGenericModal('generic-modal'); };
            const aiHandler = pageKey === 'experience' ? () => handleAiEnhance('experience') : null;
            openCrudModal(`Add ${config.title}`, config.fields, {}, aiHandler);
        };
    
        container.onclick = async (e) => {
            const card = e.target.closest('[data-id]');
            if (!card) return;
            const docId = card.dataset.id;
            const docRef = doc(db, `users/${currentUserId}/${config.collectionName}`, docId);
    
            if (e.target.closest('.delete-btn')) {
                if (confirm('Are you sure?')) await deleteDoc(docRef);
            } else if (e.target.closest('.edit-btn')) {
                 const data = { ...(await getDoc(docRef)).data(), id: docId };
                 currentCrudHandler = async (updatedData) => {
                     const id = updatedData.id; delete updatedData.id;
                     await updateDoc(doc(db, `users/${currentUserId}/${config.collectionName}`, id), updatedData);
                     closeGenericModal('generic-modal');
                 };
                 const aiHandler = pageKey === 'experience' ? () => handleAiEnhance('experience') : null;
                 openCrudModal(`Edit ${config.title}`, config.fields, data, aiHandler);
            }
        };
    }
    
    async function initializeDashboard() {
        if (!currentUserId) return;
        const profileSnap = await getDoc(doc(db, "users", currentUserId));
        const profile = profileSnap.exists() && profileSnap.data().profile ? profileSnap.data().profile : { firstName: 'User' };
        
        const target = document.getElementById('dashboard-content-target');
        if (!target) return;
        target.innerHTML = `
            <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div class="lg:col-span-2 bg-white p-8 rounded-2xl shadow-lg flex items-center">
                    <div>
                        <h3 class="text-3xl font-bold font-heading text-gray-800">Welcome back, ${profile.firstName || 'User'}!</h3>
                        <p class="text-gray-500 mt-1">Let's build something amazing today.</p>
                    </div>
                </div>
                <div class="bg-white p-6 rounded-2xl shadow-lg flex flex-col justify-center items-center text-center">
                    <img src="${profile.photoURL || 'https://placehold.co/80x80/e9d5ff/3730a3?text=User'}" class="w-20 h-20 rounded-full object-cover mb-3">
                    <p class="font-bold">${profile.firstName || ''} ${profile.lastName || ''}</p>
                    <p class="text-sm text-gray-500">${profile.headline || 'No headline yet'}</p>
                    <a href="#profile" class="mt-3 text-sm font-semibold text-purple-600 hover:underline">Edit Profile &rarr;</a>
                </div>
                <div class="lg:col-span-3 bg-white p-8 rounded-2xl shadow-lg">
                    <h3 class="text-xl font-bold font-heading mb-4">Quick Actions</h3>
                    <div class="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
                        <a href="#experience" class="quick-action-card">
                            <i class="fas fa-briefcase text-2xl"></i><span>Add Experience</span>
                        </a>
                        <a href="#projects" class="quick-action-card">
                            <i class="fas fa-project-diagram text-2xl"></i><span>Add Project</span>
                        </a>
                        <a href="#resume" class="quick-action-card">
                            <i class="fas fa-file-alt text-2xl"></i><span>Update Resume</span>
                        </a>
                        <a href="#analyzer" class="quick-action-card">
                            <i class="fas fa-chart-line text-2xl"></i><span>Analyze Resume</span>
                        </a>
                    </div>
                </div>
            </div>`;
        
        document.getElementById('share-profile-btn').onclick = () => {
            const shareUrl = `${window.location.origin}/index.html?user=${currentUserId}`;
            const urlInput = document.getElementById('share-url-input');
            const qrCodeContainer = document.getElementById('qrcode');
            
            urlInput.value = shareUrl;
            qrCodeContainer.innerHTML = '';
            new QRCode(qrCodeContainer, {
                text: shareUrl,
                width: 128,
                height: 128,
            });

            openGenericModal('share-profile-modal');
        };

        document.querySelector('#share-profile-modal .modal-close-btn').onclick = () => closeGenericModal('share-profile-modal');
        document.getElementById('copy-share-url-btn').onclick = (e) => {
            const input = document.getElementById('share-url-input');
            input.select();
            input.setSelectionRange(0, 99999);
            document.execCommand('copy');
            
            const btnText = document.getElementById('copy-btn-text');
            btnText.textContent = 'Copied!';
            setTimeout(() => { btnText.textContent = 'Copy'; }, 2000);
        };
    }
    
    async function initializeProfile() {
        if (!currentUserId) return;
        const form = document.getElementById('profile-form');
        const userDocRef = doc(db, "users", currentUserId);
        const photoPreview = document.getElementById('profile-photo-preview');
    
        const docSnap = await getDoc(userDocRef);
        if (docSnap.exists() && docSnap.data().profile) {
            const profile = docSnap.data().profile;
            Object.keys(profile).forEach(key => {
                if (form.elements[key]) form.elements[key].value = profile[key];
            });
            if(profile.photoURL) photoPreview.src = profile.photoURL;
            applyTheme(profile.themeColor);
        }
    
        form.onsubmit = async (e) => {
            e.preventDefault();
            const profileData = Object.fromEntries(new FormData(form).entries());
            try {
                await setDoc(userDocRef, { profile: profileData }, { merge: true });
                alert('Profile saved!');
            } catch (error) { console.error("Error saving profile: ", error); }
        };
        
        document.getElementById('enhance-bio-btn').onclick = () => handleAiEnhance('profile');
    
        document.getElementById('upload-photo-btn').onclick = () => document.getElementById('photo-upload').click();
        document.getElementById('photo-upload').onchange = async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const storageRef = ref(storage, `users/${currentUserId}/profile.jpg`);
            await uploadBytes(storageRef, file);
            const photoURL = await getDownloadURL(storageRef);
            await setDoc(userDocRef, { profile: { photoURL } }, { merge: true });
            photoPreview.src = photoURL;
        };
    
        document.getElementById('color-swatches').onclick = (e) => {
            if(e.target.classList.contains('color-swatch')) {
                const themeColor = e.target.dataset.color;
                applyTheme(themeColor);
                setDoc(userDocRef, { profile: { themeColor } }, { merge: true });
            }
        };
    }
    function applyTheme(color) {
        if(!color) color = '#8B5CF6';
        document.documentElement.style.setProperty('--primary-accent', color);
        document.querySelectorAll('.color-swatch').forEach(s => {
            s.classList.toggle('ring-2', s.dataset.color === color);
            s.classList.toggle('ring-offset-2', s.dataset.color === color);
            s.classList.toggle('ring-[var(--primary-accent)]', s.dataset.color === color);
        });
    }
    
    function initializeSkills() {
        if (!currentUserId) return;
        const container = document.getElementById('skills-container');
        const addBtn = document.getElementById('add-skills-btn');
        const collectionRef = collection(db, `users/${currentUserId}/skills`);
    
        onSnapshot(query(collectionRef), (snapshot) => {
            if(snapshot.empty) {
                container.innerHTML = `<div class="col-span-full border-2 border-dashed border-gray-300 rounded-2xl p-12 text-center text-gray-500">No skills added yet.</div>`;
                return;
            }
            const skillsByCategory = snapshot.docs.reduce((acc, doc) => {
                const skill = { ...doc.data(), id: doc.id };
                const category = skill.category || 'General';
                if (!acc[category]) acc[category] = [];
                acc[category].push(skill);
                return acc;
            }, {});
    
            container.innerHTML = Object.keys(skillsByCategory).map(category => `
                <div class="w-full mb-8">
                    <h3 class="section-heading">${category}</h3>
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                        ${skillsByCategory[category].map(skill => `
                            <div class="bg-white p-4 rounded-2xl shadow-lg" data-id="${skill.id}">
                                <div class="flex justify-between items-center mb-1">
                                    <p class="font-bold">${skill.name}</p>
                                    <div class="flex gap-2">
                                         <button class="text-gray-400 hover:text-purple-600 edit-btn"><i class="fas fa-pen pointer-events-none text-xs"></i></button>
                                         <button class="text-gray-400 hover:text-red-600 delete-btn"><i class="fas fa-trash pointer-events-none text-xs"></i></button>
                                    </div>
                                </div>
                                <div class="w-full bg-gray-200 rounded-full h-2.5"><div class="h-2.5 rounded-full" style="width: ${skill.level || 0}%; background-color: var(--primary-accent);"></div></div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `).join('');
        });
    
        addBtn.onclick = () => {
            currentCrudHandler = async (data) => { delete data.id; await addDoc(collectionRef, data); closeGenericModal('generic-modal'); };
            openCrudModal('Add Skill', pageConfigs.skills.fields);
        };
    
        container.onclick = async (e) => {
            const card = e.target.closest('[data-id]');
            if (!card) return;
            const docId = card.dataset.id;
            const docRef = doc(db, `users/${currentUserId}/skills`, docId);
    
            if (e.target.closest('.delete-btn')) {
                if (confirm('Are you sure?')) await deleteDoc(docRef);
            } else if (e.target.closest('.edit-btn')) {
                 const data = { ...(await getDoc(docRef)).data(), id: docId };
                 currentCrudHandler = async (updatedData) => {
                     const id = updatedData.id; delete updatedData.id;
                     await updateDoc(doc(db, `users/${currentUserId}/skills`, id), updatedData);
                     closeGenericModal('generic-modal');
                 };
                 openCrudModal('Edit Skill', pageConfigs.skills.fields, data);
            }
        };
    }
    
    function initializeAchievements() {
        setupCRUDPage('certifications');
        const achievementsContainer = document.getElementById('achievements-container');
        if (!currentUserId || !achievementsContainer) return;
    
        const checkAchievements = async () => {
            const profileSnap = await getDoc(doc(db, "users", currentUserId));
            const profileExists = profileSnap.exists() && profileSnap.data().profile?.headline;
            const collections = ['education', 'experience', 'projects', 'skills'];
            const counts = await Promise.all(collections.map(c => getDocs(collection(db, `users/${currentUserId}/${c}`)).then(snap => snap.size)));
            const [educationSize, experienceSize, projectsSize, skillsSize] = counts;
    
            const achievementsList = [
                { id: 'profile', title: 'First Step', desc: 'Completed your personal profile.', unlocked: profileExists },
                { id: 'project', title: 'Builder', desc: 'Added your first project.', unlocked: projectsSize > 0 },
                { id: 'experience', title: 'Getting Started', desc: 'Added first work experience.', unlocked: experienceSize > 0 },
                { id: 'allstar', title: 'All-Star', desc: 'Completed all main sections.', unlocked: profileExists && educationSize > 0 && experienceSize > 0 && projectsSize > 0 }
            ];
    
            achievementsContainer.innerHTML = achievementsList.map(ach => {
                return `
                <div class="achievement-card bg-white border-2 p-6 rounded-2xl text-center ${ach.unlocked ? 'unlocked border-amber-400' : 'border-gray-200'}">
                    <div class="icon-bg w-16 h-16 bg-gray-100 rounded-full mx-auto flex items-center justify-center mb-4">
                        <i class="icon-svg fas fa-trophy text-3xl ${ach.unlocked ? '' : 'text-gray-400'}"></i>
                    </div>
                    <p class="font-bold text-lg">${ach.title}</p>
                    <p class="text-sm text-gray-500">${ach.desc}</p>
                    <p class="text-sm font-bold mt-2 ${ach.unlocked ? 'text-amber-600' : 'text-gray-400'}">${ach.unlocked ? '✓ Unlocked' : 'Locked'}</p>
                </div>`;
            }).join('');
        };
    
        checkAchievements();
    }
    
    async function initializeIntegrations() {
        if(!currentUserId) return;
        const container = document.getElementById('integrations-container');
        container.innerHTML = `<div class="col-span-full flex justify-center items-center p-10"><div class="spinner"></div></div>`;
    
        const profileSnap = await getDoc(doc(db, "users", currentUserId));
        const profile = profileSnap.exists() ? profileSnap.data().profile : {};
    
        const platforms = [
            { name: 'GitHub', key: 'github', icon: 'fab fa-github', color: 'bg-gray-800' },
            { name: 'LeetCode', key: 'leetcode', icon: 'fas fa-keyboard', color: 'bg-yellow-500' },
            { name: 'HackerRank', key: 'hackerrank', icon: 'fab fa-hackerrank', color: 'bg-green-500' },
            { name: 'CodeChef', key: 'codechef', icon: 'fas fa-code', color: 'bg-blue-500' },
        ];
        
        let cardsHtml = '';
        for(const p of platforms) {
            const url = profile[p.key];
            let statsHtml = `<p class="text-xs text-red-500 font-semibold">Not Connected</p>`;
            let detailsHtml = '';
    
            if(url) {
                statsHtml = `<a href="${url}" target="_blank" class="text-xs text-green-600 font-semibold">✓ Connected</a>`;
                if (p.key === 'github') {
                    try {
                        const username = url.split('/').pop();
                        const repoResponse = await fetch(`https://api.github.com/users/${username}/repos?sort=updated`);
                        const repos = await repoResponse.json();
                        if(Array.isArray(repos) && repos.length > 0) {
                            detailsHtml = `<div class="mt-4 border-t pt-4">
                                <h4 class="font-semibold text-sm mb-2">Repositories</h4>
                                <div class="max-h-48 overflow-y-auto pr-2 space-y-2">
                                    ${repos.slice(0, 5).map(repo => `
                                        <div class="text-xs p-2 bg-gray-50 rounded">
                                            <a href="${repo.html_url}" target="_blank" class="font-bold text-gray-800 hover:text-purple-600">${repo.name}</a>
                                            <p class="text-gray-600">${repo.description || 'No description.'}</p>
                                        </div>
                                    `).join('')}
                                </div>
                            </div>`;
                        }
                    } catch (e) { console.error('GitHub API failed', e); }
                } else {
                     detailsHtml = `<div class="mt-4 border-t pt-4 text-center">
                        <p class="text-gray-600 text-sm">Integration Coming Soon</p>
                     </div>`;
                }
            }
            
            cardsHtml += `
                <div class="bg-white p-5 rounded-2xl shadow-lg flex flex-col">
                    <div class="flex items-start gap-4">
                        <div class="w-12 h-12 ${p.color} text-white flex-shrink-0 flex items-center justify-center rounded-lg text-2xl"><i class="${p.icon}"></i></div>
                        <div>
                            <p class="font-bold">${p.name}</p>
                            ${statsHtml}
                        </div>
                    </div>
                    ${detailsHtml}
                </div>`;
        }
        container.innerHTML = cardsHtml;
    }
    
    async function initializeResumeBuilder() {
        if (!currentUserId) return;
        
        const controls = document.getElementById('resume-sections-controls');
        let sectionData = {
            profile: { enabled: true, name: 'Profile Summary' },
            experience: { enabled: true, name: 'Experience' },
            education: { enabled: true, name: 'Education' },
            skills: { enabled: true, name: 'Skills' },
            projects: { enabled: false, name: 'Projects' },
            certifications: { enabled: false, name: 'Certifications' }
        };
        let sectionOrder = ['profile', 'experience', 'education', 'skills', 'projects', 'certifications'];

        const renderControls = () => {
            controls.innerHTML = sectionOrder.map(key => `
                <div class="resume-control-item" draggable="true" data-section="${key}">
                    <i class="fas fa-grip-vertical mr-2 text-gray-400 cursor-grab"></i>
                    <label class="flex-grow flex items-center">
                        <input type="checkbox" class="form-checkbox" data-section="${key}" ${sectionData[key].enabled ? 'checked' : ''}>
                        <span class="ml-2">${sectionData[key].name}</span>
                    </label>
                </div>
            `).join('');
        };

        const renderResumePreview = async () => {
            const preview = document.getElementById('resume-preview');
            preview.innerHTML = `<div class="w-full h-full flex items-center justify-center"><div class="spinner"></div></div>`;
            
            const profileDoc = await getDoc(doc(db, `users/${currentUserId}`));
            const profile = profileDoc.data()?.profile || {};
    
            const collectionsToFetch = ['experience', 'education', 'skills', 'projects', 'certifications'];
            const [experience, education, skills, projects, certifications] = await Promise.all(
                collectionsToFetch.map(c => getDocs(query(collection(db, `users/${currentUserId}/${c}`))).then(snap => snap.docs.map(d => d.data())))
            );
            
            const skillsByCategory = skills.reduce((acc, skill) => {
                const category = skill.category || 'Technical Skills';
                if (!acc[category]) acc[category] = [];
                acc[category].push(skill.name);
                return acc;
            }, {});

            let leftColHtml = '';
            let rightColHtml = '';
            
            const sectionRenderers = {
                profile: () => {
                    leftColHtml += `
                        <div class="text-center">
                            <h1 class="text-3xl font-bold font-heading" style="color: ${profile.themeColor || '#111827'}">${profile.firstName || ''} ${profile.lastName || ''}</h1>
                            <p class="text-lg text-gray-700">${profile.headline || ''}</p>
                        </div>
                        <div class="mt-6">
                            <h2 class="resume-section-title">CONTACT</h2>
                            <div class="space-y-2 mt-2 text-sm">
                                ${profile.email ? `<div><i class="fas fa-envelope fa-fw w-5 mr-1 text-gray-500"></i>${profile.email}</div>` : ''}
                                ${profile.phone ? `<div><i class="fas fa-phone fa-fw w-5 mr-1 text-gray-500"></i>${profile.phone}</div>` : ''}
                                ${profile.location ? `<div><i class="fas fa-map-marker-alt fa-fw w-5 mr-1 text-gray-500"></i>${profile.location}</div>` : ''}
                                ${profile.website ? `<div><i class="fas fa-globe fa-fw w-5 mr-1 text-gray-500"></i><a href="${profile.website}" class="hover:underline" target="_blank">Portfolio</a></div>` : ''}
                                ${profile.linkedin ? `<div><i class="fab fa-linkedin fa-fw w-5 mr-1 text-gray-500"></i><a href="${profile.linkedin}" class="hover:underline" target="_blank">LinkedIn</a></div>` : ''}
                                ${profile.github ? `<div><i class="fab fa-github fa-fw w-5 mr-1 text-gray-500"></i><a href="${profile.github}" class="hover:underline" target="_blank">GitHub</a></div>` : ''}
                            </div>
                        </div>`;
                    rightColHtml += `<div><h2 class="resume-section-title">SUMMARY</h2><p class="mt-2 text-sm">${profile.bio || ''}</p></div>`;
                },
                experience: () => {
                    if (!experience.length) return;
                    rightColHtml += `<div><h2 class="resume-section-title">EXPERIENCE</h2><div class="space-y-4 mt-2">
                        ${experience.map(exp => `
                            <div class="text-sm">
                                <p class="font-bold">${exp.title}</p>
                                <div class="flex justify-between text-xs">
                                    <p class="font-semibold text-gray-700">${exp.company}</p>
                                    <p class="text-gray-500">${exp.startDate} - ${exp.isCurrent ? 'Present' : exp.endDate}</p>
                                </div>
                                <ul class="list-disc pl-5 mt-1 text-gray-600">${(exp.description || '').split('-').filter(s => s.trim()).map(line => `<li>${line.trim()}</li>`).join('')}</ul>
                            </div>`).join('')}
                    </div></div>`;
                },
                education: () => {
                    if (!education.length) return;
                    leftColHtml += `<div class="mt-6"><h2 class="resume-section-title">EDUCATION</h2><div class="space-y-3 mt-2 text-sm">
                        ${education.map(edu => `
                            <div>
                                <p class="font-bold">${edu.institution}</p>
                                <p>${edu.degree}</p>
                                <p class="text-gray-600">${edu.fieldOfStudy}</p>
                                <p class="text-xs text-gray-500">${edu.startDate} - ${edu.endDate || 'Present'}</p>
                            </div>`).join('')}
                    </div></div>`;
                },
                skills: () => {
                     if (!skills.length) return;
                     leftColHtml += `<div class="mt-6"><h2 class="resume-section-title">SKILLS</h2><div class="space-y-3 mt-2 text-sm">
                        ${Object.keys(skillsByCategory).map(cat => `
                            <div>
                                <p class="font-bold">${cat}</p>
                                <p class="text-gray-600">${skillsByCategory[cat].join(', ')}</p>
                            </div>`).join('')}
                     </div></div>`;
                },
                projects: () => {
                    if (!projects.length) return;
                    rightColHtml += `<div><h2 class="resume-section-title">PROJECTS</h2><div class="space-y-4 mt-2">
                        ${projects.map(p => `
                            <div class="text-sm">
                                <p class="font-bold">${p.name} ${p.url ? `<a href="${p.url}" target="_blank" class="text-blue-600 font-normal hover:underline"><i class="fas fa-external-link-alt fa-xs"></i></a>` : ''}</p>
                                <p class="mt-1 text-gray-600">${p.description}</p>
                            </div>`).join('')}
                    </div></div>`;
                },
                certifications: () => {
                    if (!certifications.length) return;
                    rightColHtml += `<div><h2 class="resume-section-title">CERTIFICATIONS</h2><div class="space-y-3 mt-2">
                        ${certifications.map(cert => `
                            <div class="text-sm">
                                <p class="font-bold">${cert.name} ${cert.credentialUrl ? `<a href="${cert.credentialUrl}" target="_blank" class="text-blue-600 font-normal hover:underline"><i class="fas fa-external-link-alt fa-xs"></i></a>` : ''}</p>
                                <p class="text-gray-600">${cert.issuer}</p>
                            </div>`).join('')}
                    </div></div>`;
                }
            };
            
            sectionOrder.forEach(key => {
                if(sectionData[key].enabled && sectionRenderers[key]) {
                    sectionRenderers[key]();
                }
            });

            preview.innerHTML = `
                <div class="resume-modern">
                    <div class="resume-left-col">${leftColHtml}</div>
                    <div class="resume-right-col">${rightColHtml}</div>
                </div>`;
        };
        
        controls.onchange = (e) => {
            if (e.target.type === 'checkbox') {
                sectionData[e.target.dataset.section].enabled = e.target.checked;
                renderResumePreview();
            }
        };

        // Drag and drop logic
        let draggingElement = null;
        controls.addEventListener('dragstart', (e) => {
            draggingElement = e.target.closest('.resume-control-item');
            e.dataTransfer.effectAllowed = 'move';
            draggingElement.classList.add('dragging');
        });
        controls.addEventListener('dragover', (e) => {
            e.preventDefault();
            const target = e.target.closest('.resume-control-item');
            if (target && target !== draggingElement) {
                const rect = target.getBoundingClientRect();
                const next = (e.clientY - rect.top) / (rect.bottom - rect.top) > .5;
                controls.insertBefore(draggingElement, next && target.nextSibling || target);
            }
        });
        controls.addEventListener('dragend', () => {
            draggingElement.classList.remove('dragging');
            draggingElement = null;
            const newOrder = Array.from(controls.querySelectorAll('.resume-control-item')).map(item => item.dataset.section);
            sectionOrder = newOrder;
            renderResumePreview();
        });
    
        renderControls();
        renderResumePreview();
    }
    
    async function initializeAnalyzer() {
        if (!currentUserId) return;
        const resumeInput = document.getElementById('analyzer-resume-input');
        const analyzeBtn = document.getElementById('analyze-btn');
        const resultsContainer = document.getElementById('analyzer-results-section');
        const inputContainer = document.getElementById('analyzer-input-section');
    
        const profileDoc = await getDoc(doc(db, `users/${currentUserId}`));
        const profile = profileDoc.data()?.profile || {};
        let resumeText = `${profile.firstName || ''} ${profile.lastName || ''}\n${profile.headline || ''}\n${profile.bio || ''}\n\n`;
        const expDocs = await getDocs(query(collection(db, `users/${currentUserId}/experience`)));
        expDocs.forEach(doc => {
            const exp = doc.data();
            resumeText += `${exp.title} at ${exp.company}\n${exp.description}\n\n`;
        });
        resumeInput.value = resumeText;
        
        analyzeBtn.onclick = async () => {
            const jobDesc = document.getElementById('analyzer-job-desc-input').value;
            const userResume = resumeInput.value;
            if(!jobDesc.trim()) { alert("Please paste a job description."); return; }
    
            inputContainer.classList.add('hidden');
            resultsContainer.classList.remove('hidden');
            resultsContainer.innerHTML = `<div class="w-full text-center p-10"><div class="spinner inline-block"></div><p class="mt-4 font-semibold">Analyzing your resume with AI...</p></div>`;
    
            const prompt = `
                Analyze the following resume against the job description. 
                Provide a match score percentage (e.g., 85%).
                Identify keywords from the job description that are present in the resume.
                Identify important keywords from the job description that are missing from the resume.
                Provide 3-5 actionable suggestions for improvement.
                Format the output as a clean JSON object with keys: "matchScore", "matchingKeywords", "missingKeywords", "suggestions".
                
                Resume: "${userResume}"
                Job Description: "${jobDesc}"
            `;
            
            const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent?key=${GEMINI_API_KEY}`;
            
            try {
                const response = await fetch(url, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
                });
                if (!response.ok) {
                     const errorBody = await response.json();
                     throw new Error(`API call failed with status: ${response.status}. ${errorBody.error?.message || ''}`);
                }
                const result = await response.json();
                const text = result.candidates[0].content.parts[0].text.replace(/```json/g, '').replace(/```/g, '');
                const analysis = JSON.parse(text);
    
                const { matchScore, matchingKeywords, missingKeywords, suggestions } = analysis;
                const scoreColor = matchScore > 80 ? '#22C55E' : (matchScore > 60 ? '#F97316' : '#EF4444');
    
                resultsContainer.innerHTML = `
                    <div class="bg-white p-8 rounded-2xl shadow-lg">
                        <div class="text-center mb-8">
                             <div class="relative inline-block w-40 h-40">
                                <svg class="w-full h-full" viewBox="0 0 36 36"><path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="#e6e6e6" stroke-width="3"></path><path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="${scoreColor}" stroke-width="3" stroke-dasharray="${matchScore}, 100" stroke-linecap="round"></path></svg>
                                <div class="absolute inset-0 flex flex-col items-center justify-center">
                                    <span class="text-4xl font-bold" style="color: ${scoreColor}">${matchScore}%</span>
                                    <span class="text-sm font-semibold text-gray-600">Match Score</span>
                                </div>
                            </div>
                        </div>
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div><h3 class="font-bold text-lg mb-2">Keywords Match</h3><div class="p-4 bg-gray-50 rounded-lg">${matchingKeywords.map(k => `<span class="inline-block bg-green-100 text-green-800 text-sm font-medium mr-2 mb-2 px-2.5 py-0.5 rounded-full">${k}</span>`).join('')}</div></div>
                            <div><h3 class="font-bold text-lg mb-2">Missing Keywords</h3><div class="p-4 bg-gray-50 rounded-lg">${missingKeywords.map(k => `<span class="inline-block bg-red-100 text-red-800 text-sm font-medium mr-2 mb-2 px-2.5 py-0.5 rounded-full">${k}</span>`).join('')}</div></div>
                        </div>
                        <div class="mt-6"><h3 class="font-bold text-lg mb-2">Suggestions</h3><ul class="p-4 bg-blue-50 rounded-lg space-y-2 text-blue-800 list-disc pl-8">${suggestions.map(s => `<li>${s}</li>`).join('')}</ul></div>
                        <button id="re-analyze-btn" class="mt-6 bg-gray-200 text-gray-800 font-bold py-2 px-5 rounded-lg">Scan Again</button>
                    </div>
                `;
                document.getElementById('re-analyze-btn').onclick = () => {
                    resultsContainer.classList.add('hidden');
                    inputContainer.classList.remove('hidden');
                };
            } catch(e) {
                 let errorMessage = "Could not analyze resume. The AI service may be temporarily unavailable.";
                 if (e.message.includes("API key not valid")) {
                    errorMessage = "Your Gemini API Key is not valid. Please check it in app.js and ensure it's enabled in your Google Cloud project.";
                } else if (e.message.includes("Billing")) {
                     errorMessage = "AI feature failed. Please ensure billing is enabled for your Google Cloud project.";
                }
                 resultsContainer.innerHTML = `<div class="text-center text-red-500 p-8 bg-red-50 rounded-lg"><strong>Error:</strong> ${errorMessage}</div>`;
                 console.error(e);
            }
        };
    }
    
    
    async function initializeAdmin() {
        if (!currentUserId || currentUserId !== ADMIN_UID) {
            document.getElementById('app-content-wrapper').innerHTML = `<div id="admin-page"><header class="page-header"><h2 class="page-title">Admin Panel</h2></header><main class="page-main"><div class="p-8 text-center text-red-500"><h2>Access Denied</h2><p>You do not have permission to view this page.</p></div></main></div>`;
            return;
        }
        
        let allUsers = [];
        const userTableBody = document.getElementById('user-table-body');
        const searchInput = document.getElementById('admin-user-search');
    
        const renderUsers = (users) => {
            userTableBody.innerHTML = users.map(user => {
                const profile = user.data.profile || {};
                const createdAt = user.data.createdAt?.toDate ? user.data.createdAt.toDate().toLocaleDateString() : 'N/A';
                return `
                <tr class="border-b hover:bg-gray-50" data-id="${user.id}">
                    <td class="p-3 font-semibold">${profile.firstName || ''} ${profile.lastName || ''}</td>
                    <td class="p-3 text-gray-600">${profile.email || 'N/A'}</td>
                    <td class="p-3 text-gray-600">${createdAt}</td>
                    <td class="p-3 text-center">
                        <button class="text-blue-500 hover:text-blue-700 view-user-btn" title="View Details"><i class="fas fa-eye pointer-events-none"></i></button>
                        <button class="text-red-500 hover:text-red-700 delete-user-btn ml-4" title="Delete User"><i class="fas fa-trash pointer-events-none"></i></button>
                    </td>
                </tr>
            `}).join('');
        }
    
        onSnapshot(query(collection(db, 'users')), (snapshot) => {
            document.getElementById('total-users-stat').textContent = snapshot.size;
            
            const sevenDaysAgo = new Date();
            sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
            const newUsers = snapshot.docs.filter(doc => (doc.data().createdAt?.toDate() || 0) > sevenDaysAgo);
            document.getElementById('new-users-stat').textContent = `+${newUsers.length}`;
    
            allUsers = snapshot.docs.map(doc => ({ id: doc.id, data: doc.data() }));
            renderUsers(allUsers);
        });
    
        searchInput.addEventListener('input', () => {
            const searchTerm = searchInput.value.toLowerCase();
            const filteredUsers = allUsers.filter(user => {
                const profile = user.data.profile || {};
                const name = `${profile.firstName || ''} ${profile.lastName || ''}`.toLowerCase();
                const email = (profile.email || '').toLowerCase();
                return name.includes(searchTerm) || email.includes(searchTerm);
            });
            renderUsers(filteredUsers);
        });
        
        appContentWrapper.addEventListener('click', async (e) => {
            const target = e.target.closest('button');
            if (!target) return;
            
            const userRow = target.closest('tr');
            if (!userRow) return;
    
            const userId = userRow.dataset.id;
            
            if (target.classList.contains('delete-user-btn')) {
                if (confirm(`Are you sure you want to delete user ${userId}? This will delete all their data.`)) {
                    try {
                        await deleteDoc(doc(db, "users", userId));
                        alert("User deleted.");
                    } catch (error) {
                        console.error("Error deleting user:", error);
                        alert("Failed to delete user.");
                    }
                }
            } else if (target.classList.contains('view-user-btn')) {
                 const userModal = document.getElementById('user-details-modal');
                 const userModalTitle = document.getElementById('user-details-title');
                 const userModalContent = document.getElementById('user-details-content');
                 
                 userModalContent.innerHTML = `<div class="flex justify-center items-center p-10"><div class="spinner"></div></div>`;
                 openGenericModal('user-details-modal');
                 
                 const userDoc = await getDoc(doc(db, "users", userId));
                 const userData = userDoc.data();
                 userModalTitle.textContent = `${userData.profile.firstName || 'User'}'s Details`;
                 
                 let content = `<div><h3 class="font-bold text-lg mb-2 border-b pb-2">Profile</h3><pre class="bg-gray-100 p-2 rounded text-xs whitespace-pre-wrap">${JSON.stringify(userData.profile, null, 2)}</pre></div>`;
                 
                 const subcollections = ['education', 'experience', 'skills', 'projects', 'certifications'];
                 for (const sub of subcollections) {
                    const subDocs = await getDocs(collection(db, `users/${userId}/${sub}`));
                    if (!subDocs.empty) {
                        content += `<div class="mt-4"><h3 class="font-bold text-lg mb-2 border-b pb-2 capitalize">${sub}</h3><pre class="bg-gray-100 p-2 rounded text-xs whitespace-pre-wrap">${JSON.stringify(subDocs.docs.map(d => d.data()), null, 2)}</pre></div>`;
                    }
                 }
                 userModalContent.innerHTML = content;
            }
        });
        
        document.getElementById('user-details-close-btn').onclick = () => closeGenericModal('user-details-modal');
        document.getElementById('user-details-close-btn-2').onclick = () => closeGenericModal('user-details-modal');
    }
    
    
    async function handleAiEnhance(type) {
        const btn = type === 'profile' ? document.getElementById('enhance-bio-btn') : enhanceAiBtn;
        const spinner = btn.querySelector('.fa-spinner');
        spinner.classList.remove('hidden');
    
        let prompt = '';
        let targetElement;
    
        if (type === 'profile') {
            const bioText = document.querySelector('#profile-form textarea[name="bio"]').value;
            prompt = `Rewrite the following professional bio to be more impactful and concise for a portfolio, without making up facts: "${bioText}"`;
            targetElement = document.querySelector('#profile-form textarea[name="bio"]');
        } else if (type === 'experience') {
            const jobTitle = modalForm.elements['title'].value;
            const company = modalForm.elements['company'].value;
            const currentDescription = modalForm.elements['description'].value;
            prompt = `Based on the job title "${jobTitle}" at "${company}", rewrite and enhance the following resume description to be 3-4 professional, achievement-oriented bullet points. Each point must start with '- '. Current description for context: "${currentDescription}"`;
            targetElement = modalForm.elements['description'];
        }
    
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent?key=${GEMINI_API_KEY}`;
        
        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
            });
            if (!response.ok) {
                const errorBody = await response.json();
                throw new Error(`API call failed with status: ${response.status}. ${errorBody.error?.message || ''}`);
            }
            const result = await response.json();
            targetElement.value = result.candidates[0].content.parts[0].text;
        } catch (e) {
            let errorMessage = "Sorry, the AI enhancement failed. Please try again.";
            if (e.message.includes("API key not valid")) {
                errorMessage = "Your Gemini API Key is not valid. Please check it in app.js.";
            } else if (e.message.includes("Billing")) {
                errorMessage = "AI enhancement failed. Please ensure billing is enabled for your Google Cloud project.";
            }
            alert(errorMessage);
            console.error("AI enhancement failed:", e);
        } finally {
            spinner.classList.add('hidden');
        }
    }

}

