// =============================================
        // FUNÇÃO DE DEBOUNCE
        // =============================================
        function debounce(func, delay) {
            let timeoutId;
            return function(...args) {
                clearTimeout(timeoutId);
                timeoutId = setTimeout(() => {
                    func.apply(this, args);
                }, delay);
            };
        }

        // =============================================
        // FUNÇÃO PARA CARREGAR VENDEDORES
        // =============================================

        async function carregarVendedores() {
            const select = document.getElementById('vendedorSelect');
            
            try {
                select.innerHTML = '<option value="">Carregando vendedores...</option>';
                
                const response = await fetch('https://script.google.com/macros/s/AKfycbzHwIggVl6Sc-n9BcxJphpTknnYSmXXlkBzv2kPuGPb3ZehtCM8mwcA11-jNR8hy2PLDA/exec?t=' + Date.now());
                
                if (!response.ok) throw new Error(`Erro: ${response.status}`);
                
                const { status, data } = await response.json();
                
                if (status !== "success" || !Array.isArray(data)) {
                    throw new Error("Formato de dados inválido");
                }
                
                select.innerHTML = '<option value="">Selecione o vendedor</option>';
                
                data
                    .filter(vendedor => typeof vendedor === 'string' && vendedor.trim() !== '')
                    .sort((a, b) => a.trim().localeCompare(b.trim()))
                    .forEach(vendedor => {
                        const option = new Option(vendedor.trim(), vendedor.trim());
                        select.add(option);
                    });
                    
            } catch (error) {
                const loaderId = tipoEndereco === 'entrega' ? 'cep-loader' : 'cepCobranca-loader';
                const loaderElement = document.getElementById(loaderId);
                if(loaderElement) loaderElement.style.display = 'none';
                console.error('Erro ao carregar vendedores:', error);
                
                select.innerHTML = '<option value="">Erro ao carregar</option>';
                
                const fallback = [
                    "WALTER VALE", "CLEIDE FRANCO", "FABIO PEREIRA", 
                    "GERSON", "GUILHERME", "TAMIRES"
                ];
                
                fallback.forEach(vendedor => {
                    const option = new Option(vendedor, vendedor);
                    select.add(option);
                });
            }
        }

        // =============================================
        // VARIÁVEIS GLOBAIS PARA CONTROLE DOS PASSOS
        // =============================================
        let currentStep = 0;
        const steps = document.querySelectorAll('.form-step');
        const progressBar = document.getElementById('progressBar');
        const stepDots = document.querySelectorAll('.step-dot');
        const prevBtn = document.querySelector('.btn-prev');
        const nextBtn = document.querySelector('.btn-next');
        const submitBtn = document.querySelector('.btn-submit');

        function init() {
            const select = document.getElementById('vendedorSelect');
            if (!select) {
                console.error('Elemento select não encontrado!');
                return;
            }
            
            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', carregarVendedores);
            } else {
                carregarVendedores();
            }
        }

        init();
        
        // =============================================
        // VALIDAÇÃO DE CPF/CNPJ (ROBUSTA)
        // =============================================
        
        function validarCPF(cpf) { 
            cpf = cpf.replace(/\D/g, '');
            
            if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) {
                return false;
            }

            let soma = 0;
            for (let i = 0; i < 9; i++) {
                soma += parseInt(cpf.charAt(i)) * (10 - i);
            }
            let resto = 11 - (soma % 11);
            let digitoVerificador1 = resto > 9 ? 0 : resto;

            if (digitoVerificador1 !== parseInt(cpf.charAt(9))) {
                return false;
            }

            soma = 0;
            for (let i = 0; i < 10; i++) {
                soma += parseInt(cpf.charAt(i)) * (11 - i);
            }
            resto = 11 - (soma % 11);
            let digitoVerificador2 = resto > 9 ? 0 : resto;

            return digitoVerificador2 === parseInt(cpf.charAt(10));
        }

        function validarCNPJ(cnpj) {
            cnpj = cnpj.replace(/\D/g, '');
            
            if (cnpj.length !== 14 || /^(\d)\1{13}$/.test(cnpj)) {
                return false;
            }

            let tamanho = cnpj.length - 2;
            let numeros = cnpj.substring(0, tamanho);
            let digitos = cnpj.substring(tamanho);
            let soma = 0;
            let pos = tamanho - 7;
            
            for (let i = tamanho; i >= 1; i--) {
                soma += parseInt(numeros.charAt(tamanho - i)) * pos--;
                if (pos < 2) {
                    pos = 9;
                }
            }
            
            let resultado = soma % 11 < 2 ? 0 : 11 - (soma % 11);
            if (resultado !== parseInt(digitos.charAt(0))) {
                return false;
            }

            tamanho = tamanho + 1;
            numeros = cnpj.substring(0, tamanho);
            soma = 0;
            pos = tamanho - 7;
            
            for (let i = tamanho; i >= 1; i--) {
                soma += parseInt(numeros.charAt(tamanho - i)) * pos--;
                if (pos < 2) {
                    pos = 9;
                }
            }
            
            resultado = soma % 11 < 2 ? 0 : 11 - (soma % 11);
            return resultado === parseInt(digitos.charAt(1));
        }

        function validarCpfCnpj(valor) {
            const apenasNumeros = valor.replace(/\D/g, '');
            
            if (apenasNumeros.length === 11) {
                if (!validarCPF(apenasNumeros)) {
                    return { valido: false, tipo: 'CPF', mensagem: 'CPF inválido' };
                }
            } else if (apenasNumeros.length === 14) {
                if (!validarCNPJ(apenasNumeros)) {
                    return { valido: false, tipo: 'CNPJ', mensagem: 'CNPJ inválido' };
                }
            } else {
                return { valido: false, tipo: 'GERAL', mensagem: 'Documento inválido' };
            }
            
            return { valido: true };
        }

        // =============================================
        // CONSULTA CNPJ COM OPEN CNPJ (API OFICIAL)
        // =============================================

        async function consultarCNPJ(cnpj) {
            const btnConsultar = document.getElementById('btnConsultarCNPJ');
            const cpfCnpjInput = document.getElementById('cpfCnpj');
            const nomeRazaoInput = document.getElementById('nomeRazao');
            const rgIeInput = document.getElementById('rgIe');
            const cpfCnpjErroElement = document.getElementById('cpfCnpjErro');
            const contribuinteGroup = document.getElementById('contribuinteIsentoGroup');
            
            try {
                document.getElementById('cnpj-loader').style.display = 'inline-block';
                btnConsultar.disabled = true;
                cpfCnpjInput.disabled = true;
                
                cpfCnpjInput.classList.remove('invalid');
                cpfCnpjErroElement.textContent = '';
                
                const cnpjNumeros = cnpj.replace(/\D/g, '');
                
                if (cnpjNumeros.length !== 14 || !validarCNPJ(cnpjNumeros)) {
                    throw new Error('CNPJ inválido');
                }
                
                const response = await fetch(`https://open.cnpja.com/office/${cnpjNumeros}`, {
                    headers: {
                        'Authorization': 'Bearer 1df95279-b174-4c39-bef4-67e9b1e2e9ea-0c9d7930-13d1-4c38-8988-1eb6cedfab01'
                    }
                });
                
                if (!response.ok) {
                    const errorData = await response.json();
                    throw new Error(errorData.message || 'Erro na consulta à API');
                }
                
                const data = await response.json();
                console.log('Dados retornados pela API:', data);
                let mensagensSucesso = [];
                
                if (data.company?.name) {
                    nomeRazaoInput.value = data.company.name.toUpperCase();
                    mensagensSucesso.push('Razão Social preenchida');
                }
                
                if (data.registrations && Array.isArray(data.registrations)) {
                    let ie = data.registrations.find(i => i.type?.text === 'IE Normal');
                    
                    if (!ie && data.registrations.length > 0) {
                        ie = data.registrations[0];
                    }
                    
                    if (ie?.number) {
                        let ieNumeros = ie.number.replace(/\D/g, '');
                        
                        if (ie.state === 'SP' && ieNumeros.length === 12) {
                            rgIeInput.value = ieNumeros.replace(/(\d{3})(\d{3})(\d{3})(\d{3})/, '$1.$2.$3.$4');
                        } else {
                            rgIeInput.value = ie.number;
                        }
                        mensagensSucesso.push('Inscrição Estadual preenchida');
                    }
                }
                
                if (mensagensSucesso.length > 0) {
                    cpfCnpjErroElement.textContent = mensagensSucesso.join(', ') + ' automaticamente';
                    cpfCnpjErroElement.style.color = 'var(--success-color)';
                    
                    // Mostrar checkbox após consulta bem-sucedida
                    contribuinteGroup.classList.remove('checkbox-hidden');
                    contribuinteGroup.classList.add('checkbox-visible');
                } else {
                    cpfCnpjErroElement.textContent = 'CNPJ válido, mas nenhum dado adicional encontrado';
                    cpfCnpjErroElement.style.color = 'var(--text-light)';
                    
                    // Mostrar checkbox mesmo sem dados adicionais
                    contribuinteGroup.classList.remove('checkbox-hidden');
                    contribuinteGroup.classList.add('checkbox-visible');
                }
                
            } catch (error) {
                const loaderId = tipoEndereco === 'entrega' ? 'cep-loader' : 'cepCobranca-loader';
                const loaderElement = document.getElementById(loaderId);
                if(loaderElement) loaderElement.style.display = 'none';
                console.error('Erro ao consultar CNPJ:', error);
                cpfCnpjErroElement.textContent = error.message || 'Erro ao consultar CNPJ';
                cpfCnpjErroElement.style.color = 'var(--error-color)';
                cpfCnpjInput.classList.add('invalid');
                
                // Ocultar checkbox em caso de erro
                document.getElementById('contribuinteIsentoGroup').classList.add('checkbox-hidden');
                document.getElementById('contribuinteIsentoGroup').classList.remove('checkbox-visible');
            } finally {
                document.getElementById('cnpj-loader').style.display = 'none';
                btnConsultar.disabled = false;
                cpfCnpjInput.disabled = false;
            }
        }

        // =============================================
        // CONSULTA CEP CORRIGIDA (FUNCIONANDO)
        // =============================================

        async function consultarCEP(cep, tipoEndereco = 'entrega') {
            const loaderId = tipoEndereco === 'entrega' ? 'cep-loader' : 'cepCobranca-loader';
            const loaderElement = document.getElementById(loaderId);
            if(loaderElement) loaderElement.style.display = 'inline-block';
            const cepNumeros = cep.replace(/\D/g, '');
            
            if (cepNumeros.length !== 8) {
                return { success: false, message: 'CEP deve ter 8 dígitos' };
            }

            try {
                // Tenta ViaCEP primeiro
                let response = await fetch(`https://viacep.com.br/ws/${cepNumeros}/json/`);
                let data = await response.json();

                // Se ViaCEP não encontrar, tenta BrasilAPI
                if (data.erro) {
                    response = await fetch(`https://brasilapi.com.br/api/cep/v1/${cepNumeros}`);
                    data = await response.json();
                    
                    if (!data.erro) {
                        data = {
                            logradouro: data.street || '',
                            bairro: data.neighborhood || '',
                            localidade: data.city || '',
                            uf: data.state || ''
                        };
                    }
                }

                // Se ainda não encontrou, retorna erro
                if (data.erro || !data.logradouro) {
                    throw new Error('CEP não encontrado');
                }

                // Preenche os campos do formulário
                const prefix = tipoEndereco === 'entrega' ? 'Entrega' : 'Cobranca';
                
                document.getElementById(`endereco${prefix}`).value = data.logradouro ? data.logradouro.toUpperCase() : '';
                document.getElementById(`bairro${prefix}`).value = data.bairro ? data.bairro.toUpperCase() : '';
                document.getElementById(`cidade${prefix}`).value = data.localidade ? data.localidade.toUpperCase() : '';

                // Foca no campo número
                setTimeout(() => {
                    document.getElementById(`numero${prefix}`).focus();
                const loaderId = tipoEndereco === 'entrega' ? 'cep-loader' : 'cepCobranca-loader';
                const loaderElement = document.getElementById(loaderId);
                if(loaderElement) loaderElement.style.display = 'none';
                }, 100);

                return { success: true, message: 'Endereço preenchido automaticamente' };
                
            } catch (error) {
                const loaderId = tipoEndereco === 'entrega' ? 'cep-loader' : 'cepCobranca-loader';
                const loaderElement = document.getElementById(loaderId);
                if(loaderElement) loaderElement.style.display = 'none';
                console.error('Erro ao consultar CEP:', error);
                return { 
                    success: false, 
                    message: error.message || 'Erro ao consultar CEP. Preencha manualmente.'
                };
            }
        }

        // =============================================
        // FUNCIONALIDADES DO FORMULÁRIO
        // =============================================

        function updateProgress() {
            const progress = ((currentStep + 1) / steps.length) * 100;
            progressBar.style.width = `${progress}%`;
            
            stepDots.forEach((dot, index) => {
                if (index <= currentStep) {
                    dot.classList.add('active');
                } else {
                    dot.classList.remove('active');
                }
            });
        }

        function showStep(index) {
            if (index < 0) index = 0;
            if (index >= steps.length) index = steps.length - 1;
            
            currentStep = index;
            
            steps.forEach((step, i) => {
                step.classList.toggle('active', i === index);
            });
            
            prevBtn.style.display = index === 0 ? 'none' : 'flex';
            nextBtn.style.display = index === steps.length - 1 ? 'none' : 'flex';
            submitBtn.style.display = index === steps.length - 1 ? 'flex' : 'none';
            
            updateProgress();
            
            window.scrollTo({
                top: document.querySelector('.form-container').offsetTop - 20,
                behavior: 'smooth'
            });
            
            if (index === steps.length - 1) {
                generateSummary();
            }
            
            // Anima os campos do formulário ao mudar de passo
            const formGroups = steps[index].querySelectorAll('.form-group');
            formGroups.forEach((group, i) => {
                group.style.opacity = '0';
                group.style.transform = 'translateY(10px)';
                group.style.transitionDelay = `${i * 0.05}s`;
                
                setTimeout(() => {
                    group.style.opacity = '1';
                    group.style.transform = 'translateY(0)';
                }, 50);
            });
        }

        function generateSummary() {
            const form = document.getElementById('multiForm');
            const inputs = form.querySelectorAll('input, select, textarea');
            let summaryHTML = '<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px;">';
            
            inputs.forEach(input => {
                if (input.name && input.value && input.type !== 'checkbox') {
                    let label = '';
                    if (input.id) {
                        const labelElement = form.querySelector(`label[for="${input.id}"]`);
                        if (labelElement) {
                            label = labelElement.textContent.replace('*', '').trim();
                        }
                    }
                    
                    if (!label) {
                        const parentGroup = input.closest('.form-group');
                        if (parentGroup) {
                            const labelElement = parentGroup.querySelector('label');
                            if (labelElement) {
                                label = labelElement.textContent.replace('*', '').trim();
                            }
                        }
                    }
                    
                    if (!label) {
                        label = input.name.replace('_', ' ').toUpperCase();
                    }
                    
                    summaryHTML += `
                        <div style="margin-bottom: 10px;">
                            <strong style="color: var(--primary-color);">${label}:</strong>
                            <p style="margin-top: 2px; word-break: break-word;">${input.value}</p>
                        </div>
                    `;
                }
            });
            
            summaryHTML += '</div>';
            document.getElementById('resumoDados').innerHTML = summaryHTML;
        }

        function nextStep() {
            const currentInputs = steps[currentStep].querySelectorAll('input[required], select[required], textarea[required]');
            let allValid = true;
            let errorDisplayed = false;

            const oldMsg = document.querySelector('.error-global');
            if (oldMsg) oldMsg.remove();

            if (currentStep === 0) {
                const cpfCnpjInput = document.getElementById('cpfCnpj');
                const validacao = validarCpfCnpj(cpfCnpjInput.value);
                
                if (!validacao.valido) {
                    cpfCnpjInput.classList.add('invalid');
                    document.getElementById('cpfCnpjErro').textContent = validacao.mensagem;
                    allValid = false;
                    if (!errorDisplayed) {
                        cpfCnpjInput.focus();
                        errorDisplayed = true;
                    }
                }
                
                const isIsento = document.getElementById('contribuinteIsento').checked;
                const rgIeInput = document.getElementById('rgIe');
                
                if (!isIsento) {
                    const rgIeValue = rgIeInput.value.replace(/\D/g, '');
                    
                    if (rgIeValue.length < 8 || rgIeValue.length > 12) {
                        rgIeInput.classList.add('invalid');
                        document.getElementById('rgIeError').textContent = 'RG/IE deve ter entre 8 e 12 dígitos';
                        allValid = false;
                        if (!errorDisplayed) {
                            rgIeInput.focus();
                            errorDisplayed = true;
                        }
                    }
                }
                
                const vendedorSelect = document.querySelector('select[name="vendedor"]');
                if (!vendedorSelect.value) {
                    vendedorSelect.classList.add('invalid');
                    allValid = false;
                    if (!errorDisplayed) {
                        vendedorSelect.focus();
                        errorDisplayed = true;
                    }
                }
            } else if (currentStep === 1) {
                const emailInput = document.getElementById('emailInput');
                if (!validarEmail(emailInput.value)) {
                    emailInput.classList.add('invalid');
                    document.getElementById('emailError').textContent = 'Por favor, insira um email válido (exemplo: nome@dominio.com)';
                    allValid = false;
                    if (!errorDisplayed) {
                        emailInput.focus();
                        errorDisplayed = true;
                    }
                }

                const telefoneInput = document.getElementById('telefone1');
                if (!validarTelefone(telefoneInput.value)) {
                    telefoneInput.classList.add('invalid');
                    document.getElementById('telefoneError').textContent = 'Telefone deve ter 10 ou 11 dígitos';
                    allValid = false;
                    if (!errorDisplayed) {
                        telefoneInput.focus();
                        errorDisplayed = true;
                    }
                }
            } else if (currentStep === 2) {
                const cepInput = document.getElementById('cepEntrega');
                if (!validarCEP(cepInput.value.replace(/\D/g, ''))) {
                    cepInput.classList.add('invalid');
                    document.getElementById('cepError').textContent = 'CEP deve ter 8 dígitos';
                    allValid = false;
                    if (!errorDisplayed) {
                        cepInput.focus();
                        errorDisplayed = true;
                    }
                }
            }

            currentInputs.forEach(input => {
                input.classList.remove('invalid');
                
                if (input.id === 'rgIe' && document.getElementById('contribuinteIsento').checked) {
                    return;
                }
                
                if (!input.value.trim()) {
                    input.classList.add('invalid');
                    allValid = false;
                    if (!errorDisplayed) {
                        input.focus();
                        errorDisplayed = true;
                    }
                }
            });

            if (!allValid) {
                if (!document.querySelector('.error-global')) {
                    const msg = document.createElement('div');
                    msg.className = 'error error-global';
                    msg.textContent = 'Por favor, corrija os campos destacados antes de continuar.';
                    steps[currentStep].insertBefore(msg, steps[currentStep].firstChild);
                }
                return;
            }

            if (currentStep === 2 && document.getElementById('usarMesmoEndereco').value === 'nao') {
                currentStep++;
            }

            currentStep++;
            showStep(currentStep);
            
            window.scrollTo({
                top: document.querySelector('.form-container').offsetTop - 20,
                behavior: 'smooth'
            });
        }

        function prevStep() {
            const oldMsg = document.querySelector('.error-global');
            if (oldMsg) oldMsg.remove();

            if (currentStep === 4 && document.getElementById('usarMesmoEndereco').value === 'nao') {
                currentStep -= 2;
            } else {
                currentStep--;
            }
            
            showStep(currentStep);
            window.scrollTo({
                top: document.querySelector('.form-container').offsetTop - 20,
                behavior: 'smooth'
            });
        }

        // =============================================
        // FUNÇÕES AUXILIARES
        // =============================================

        function validateField(input, validator, errorMessage, errorElementId) {
            const errorElement = document.getElementById(errorElementId);
            const value = input.value.trim();
            
            if (value === '') {
                input.classList.remove('invalid');
                errorElement.textContent = '';
                return true;
            }

            let isValid = validator(value);
            
            // Tratamento especial para CPF/CNPJ
            if (input.id === 'cpfCnpj') {
                const validationResult = validator(value);
                isValid = validationResult.valido;
                errorMessage = validationResult.mensagem;
            }
            
            // Tratamento especial para RG/IE
            if (input.id === 'rgIe' && document.getElementById('contribuinteIsento').checked) {
                input.classList.remove('invalid');
                errorElement.textContent = '';
                return true;
            }

            if (!isValid) {
                input.classList.add('invalid');
                errorElement.textContent = errorMessage;
                return false;
            } else {
                input.classList.remove('invalid');
                errorElement.textContent = '';
                return true;
            }
        }

        function autoUppercase(input) {
            if (input.type === 'email' || input.name === 'link_entrega') return;
            
            const numericFields = ['cpf_cnpj', 'rg_ie', 'telefone1', 'telefone2', 'cep_entrega', 'cep_cobranca'];
            if (numericFields.includes(input.name)) return;
            
            const start = input.selectionStart;
            const end = input.selectionEnd;
            
            input.value = input.value.toUpperCase();
            
            input.setSelectionRange(start, end);
        }

        function validarEmail(email) {
            const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            return re.test(email);
        }

        function validarTelefone(telefone) {
            const apenasNumeros = telefone.replace(/\D/g, '');
            return apenasNumeros.length >= 10 && apenasNumeros.length <= 11;
        }

        function validarCEP(cep) {
            return cep.replace(/\D/g, '').length === 8;
        }

        function mascaraTelefone(campo) {
            let valor = campo.value.replace(/\D/g, '');
            
            if (valor.length > 11) {
                valor = valor.substring(0, 11);
            }
            
            if (valor.length > 10) {
                campo.value = valor.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
            } else if (valor.length > 6) {
                campo.value = valor.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3');
            } else if (valor.length > 2) {
                campo.value = valor.replace(/(\d{2})/, '($1) ');
            } else {
                campo.value = valor;
            }
        }

        function mascaraCep(campo) {
            let valor = campo.value.replace(/\D/g, '');
            
            if (valor.length > 8) {
                valor = valor.substring(0, 8);
            }
            
            campo.value = valor.replace(/(\d{5})(\d{3})/, '$1-$2');
        }

        function mascaraCpfCnpj(campo) {
            const valor = campo.value.replace(/\D/g, '');
            const contribuinteGroup = document.getElementById('contribuinteIsentoGroup');
            
            // Resetar checkbox
            document.getElementById('contribuinteIsento').checked = false;
            contribuinteGroup.classList.remove('checkbox-visible');
            contribuinteGroup.classList.add('checkbox-hidden');
            
            // Aplicar máscara
            if (valor.length > 14) {
                campo.value = campo.value.substring(0, 18);
                return;
            }
            
            if (valor.length <= 11) {
                campo.value = valor.replace(/(\d{3})(\d)/, '$1.$2')
                                 .replace(/(\d{3})(\d)/, '$1.$2')
                                 .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
            } else {
                campo.value = valor.replace(/(\d{2})(\d)/, '$1.$2')
                                 .replace(/(\d{3})(\d)/, '$1.$2')
                                 .replace(/(\d{3})(\d{4})(\d)/, '$1/$2-$3');
            }
            
            // Validação
            if (valor.length === 11 || valor.length === 14) {
                const validacao = validarCpfCnpj(campo.value);
                if (!validacao.valido) {
                    campo.classList.add('invalid');
                    document.getElementById('cpfCnpjErro').textContent = validacao.mensagem;
                } else {
                    campo.classList.remove('invalid');
                    document.getElementById('cpfCnpjErro').textContent = '';
                    
                    // Mostrar checkbox apenas para CNPJ válido
                    if (valor.length === 14) {
                        contribuinteGroup.classList.remove('checkbox-hidden');
                        contribuinteGroup.classList.add('checkbox-visible');
                    }
                }
            }
            
            // Atualizar botão de consulta
            const btnConsultar = document.getElementById('btnConsultarCNPJ');
            btnConsultar.disabled = valor.length !== 14;
        }

        function mascaraRgIe(campo) {
            let valor = campo.value.replace(/\D/g, '');
            
            if (valor.length > 12) {
                campo.value = campo.value.substring(0, 16);
                return;
            }
            
            // Verifica se é um RG de 8 dígitos (formato XX.XXX.XXX)
            if (valor.length <= 8) {
                valor = valor.replace(/(\d{2})(\d{3})(\d{3})/, '$1.$2.$3');
            } 
            // Verifica se é um RG de 9 dígitos (formato XX.XXX.XXX-X)
            else if (valor.length <= 9) {
                valor = valor.replace(/(\d{2})(\d{3})(\d{3})(\d{1})/, '$1.$2.$3-$4');
            } 
            // Verifica se é uma IE (Inscrição Estadual) com 12 dígitos (formato XXX.XXX.XXX.XXX)
            else {
                valor = valor.replace(/(\d{3})(\d{3})(\d{3})(\d{3})/, '$1.$2.$3.$4');
            }
            campo.value = valor;
        }

        // =============================================
        // INICIALIZAÇÃO
        // =============================================

        document.addEventListener('DOMContentLoaded', function() {
            
            // =============================================
            // VALIDAÇÃO EM TEMPO REAL (ON-THE-FLY)
            // =============================================

            // CPF/CNPJ
            document.getElementById('cpfCnpj').addEventListener('input', function() {
                validateField(this, validarCpfCnpj, 'Documento inválido', 'cpfCnpjErro');
            });

            // Email
            document.getElementById('emailInput').addEventListener('input', function() {
                validateField(this, validarEmail, 'Por favor, insira um email válido', 'emailError');
            });

            // Telefone
            document.getElementById('telefone1').addEventListener('input', function() {
                validateField(this, validarTelefone, 'Telefone deve ter 10 ou 11 dígitos', 'telefoneError');
            });

            // RG/IE
            document.getElementById('rgIe').addEventListener('input', function() {
                const rgIeValue = this.value.replace(/\\D/g, '');
                const isValid = rgIeValue.length === 0 || (rgIeValue.length >= 8 && rgIeValue.length <= 12);
                validateField(this, () => isValid, 'RG/IE deve ter entre 8 e 12 dígitos', 'rgIeError');
            });

            // =============================================
            // INICIALIZAÇÃO E EVENTOS EXISTENTES
            // =============================================
            document.querySelectorAll('input[type="text"], textarea').forEach(input => {
                input.addEventListener('input', function() {
                    autoUppercase(this);
                });
            });

            const cpfCnpjInput = document.getElementById('cpfCnpj');
            cpfCnpjInput.addEventListener('input', function() {
                mascaraCpfCnpj(this);
            });
            
            cpfCnpjInput.addEventListener('blur', function() {
                // A validação principal é feita no 'input', aqui apenas tratamos a exibição do checkbox
                const valor = this.value.replace(/\D/g, '');
                const contribuinteGroup = document.getElementById('contribuinteIsentoGroup');
                
                if (valor.length === 14 && validarCNPJ(valor)) {
                    contribuinteGroup.classList.remove('checkbox-hidden');
                    contribuinteGroup.classList.add('checkbox-visible');
                } else {
                    contribuinteGroup.classList.add('checkbox-hidden');
                    contribuinteGroup.classList.remove('checkbox-visible');
                }
            });

            document.getElementById('btnConsultarCNPJ').addEventListener('click', function() {
                const cpfCnpjInput = document.getElementById('cpfCnpj');
                const valor = cpfCnpjInput.value.replace(/\D/g, '');
                
                if (valor.length === 14) {
                    consultarCNPJ(valor);
                } else {
                    cpfCnpjInput.classList.add('invalid');
                    document.getElementById('cpfCnpjErro').textContent = 'CNPJ deve ter 14 dígitos para consulta.';
                }
            });
                    document.getElementById('cpfCnpjErro').textContent = 'Informe um CNPJ válido para consultar';
                    document.getElementById('cpfCnpj').classList.add('invalid');
                }
            });

            const rgIeInput = document.getElementById('rgIe');
            rgIeInput.addEventListener('input', function() {
                mascaraRgIe(this);
            });
            
            rgIeInput.addEventListener('blur', function() {
                // A validação principal é feita no 'input', aqui apenas garantimos a validação final
                const rgIeValue = this.value.replace(/\\D/g, '');
                const isValid = rgIeValue.length === 0 || (rgIeValue.length >= 8 && rgIeValue.length <= 12);
                validateField(this, () => isValid, 'RG/IE deve ter entre 8 e 12 dígitos', 'rgIeError');
            });

            document.getElementById('telefone1').addEventListener('input', function() {
                mascaraTelefone(this);
            });
            
            document.getElementById('telefone2').addEventListener('input', function() {
                mascaraTelefone(this);
            });

            document.getElementById('cepEntrega').addEventListener('input', function() {
                mascaraCep(this);
                const cepNumeros = this.value.replace(/\D/g, '');
                if (cepNumeros.length === 8) {
                    debouncedConsultarCepEntrega(this);
                }
            });
            
            const debouncedConsultarCepEntrega = debounce(async function(cepInput) {
                const cepNumeros = cepInput.value.replace(/\D/g, '');
                const errorElement = document.getElementById('cepError');
                
                if (cepNumeros.length === 8) {
                    cepInput.disabled = true;
                    // O loader é controlado dentro da função consultarCEP
                    
                    try {
                        const resultado = await consultarCEP(cepNumeros, 'entrega');
                        
                        if (resultado.success) {
                            errorElement.textContent = resultado.message;
                            errorElement.className = 'success';
                        } else {
                            errorElement.textContent = resultado.message;
                            errorElement.className = 'error';
                        }
                    } catch (error) {
                        errorElement.textContent = 'Erro ao consultar CEP. Preencha manualmente.';
                        errorElement.className = 'error';
                    } finally {
                        cepInput.disabled = false;
                        setTimeout(() => {
                            errorElement.textContent = '';
                        }, 5000);
                    }
                } else {
                    errorElement.textContent = '';
                }
            }, 1000); // Debounce de 1000ms

            document.getElementById('cepEntrega').addEventListener('blur', function() {
                // A consulta é feita no 'input' com debounce. Aqui apenas garante a validação final.
                const cepNumeros = this.value.replace(/\D/g, '');
                const errorElement = document.getElementById('cepError');
                
                if (cepNumeros.length !== 8 && cepNumeros.length > 0) {
                    this.classList.add('invalid');
                    errorElement.textContent = 'CEP deve ter 8 dígitos';
                    errorElement.className = 'error';
                } else {
                    this.classList.remove('invalid');
                    if (errorElement.className === 'error') {
                        errorElement.textContent = '';
                    }
                }
            });

            document.getElementById('cepEntrega').addEventListener('input', function() {
                mascaraCep(this);
                debouncedConsultarCepEntrega(this);
            });
const debouncedConsultarCepCobranca = debounce(async function(cepInput) {
                const cepNumeros = cepInput.value.replace(/\D/g, '');
                const errorElement = document.getElementById('cepCobrancaError');
                
                if (cepNumeros.length === 8) {
                    cepInput.disabled = true;
                    // O loader é controlado dentro da função consultarCEP
                    
                    try {
                        const resultado = await consultarCEP(cepNumeros, 'cobranca');
                        
                        if (resultado.success) {
                            errorElement.textContent = resultado.message;
                            errorElement.className = 'success';
                        } else {
                            errorElement.textContent = resultado.message;
                            errorElement.className = 'error';
                        }
                    } catch (error) {
                        errorElement.textContent = 'Erro ao consultar CEP. Preencha manualmente.';
                        errorElement.className = 'error';
                    } finally {
                        cepInput.disabled = false;
                        setTimeout(() => {
                            errorElement.textContent = '';
                        }, 5000);
                    }
                } else {
                    errorElement.textContent = '';
                }
            }, 1000); // Debounce de 1000ms

            document.getElementById('cepCobranca').addEventListener('blur', function() {
                // A consulta é feita no 'input' com debounce. Aqui apenas garante a validação final.
                const cepNumeros = this.value.replace(/\D/g, '');
                const errorElement = document.getElementById('cepCobrancaError');
                
                if (cepNumeros.length !== 8 && cepNumeros.length > 0) {
                    this.classList.add('invalid');
                    errorElement.textContent = 'CEP deve ter 8 dígitos';
                    errorElement.className = 'error';
                } else {
                    this.classList.remove('invalid');
                    if (errorElement.className === 'error') {
                        errorElement.textContent = '';
                    }
                }
            });

          document.getElementById('cepCobranca').addEventListener('input', function() {
                mascaraCep(this);
                const cepNumeros = this.value.replace(/\D/g, '');
                if (cepNumeros.length === 8) {
                    debouncedConsultarCepCobranca(this);
                }
            });
emailInput.addEventListener('blur', function() {
        // A validação principal é feita no 'input', aqui apenas garantimos a validação final
        validateField(this, validarEmail, 'Por favor, insira um email válido', 'emailError');
    });

            const telefoneInput = document.getElementById('telefone1');
telefoneInput.addEventListener('blur', function() {
        // A validação principal é feita no 'input', aqui apenas garantimos a validação final
        validateField(this, validarTelefone, 'Telefone deve ter 10 ou 11 dígitos', 'telefoneError');
    });}],path:

            document.getElementById('contribuinteIsento').addEventListener('change', function() {
                const rgIeInput = document.getElementById('rgIe');
                const rgIeRequired = document.getElementById('rgIeRequired');
                
                if (this.checked) {
                    rgIeInput.removeAttribute('required');
                    rgIeRequired.style.display = 'none';
                    rgIeInput.classList.remove('invalid');
                    document.getElementById('rgIeError').textContent = '';
                } else {
                    rgIeInput.setAttribute('required', '');
                    rgIeRequired.style.display = 'inline';
                }
            });

            document.getElementById('usarMesmoEndereco').addEventListener('change', function() {
                if (this.value === 'sim') {
                    // Se selecionou "Sim" para usar o mesmo endereço
                    const camposEntrega = ['cep', 'endereco', 'numero', 'bairro', 'cidade', 'complemento'];
                    
                    camposEntrega.forEach(campo => {
                        const valorEntrega = document.querySelector(`[name="${campo}_entrega"]`).value;
                        document.querySelector(`[name="${campo}_cobranca"]`).value = valorEntrega;
                    });
                }
            });

            // Anima os campos do formulário ao carregar
            const formGroups = document.querySelectorAll('.form-step.active .form-group');
            formGroups.forEach((group, index) => {
                group.style.opacity = '0';
                group.style.transform = 'translateY(10px)';
                group.style.transition = 'all 0.4s ease-out';
                group.style.transitionDelay = `${index * 0.05}s`;
                
                setTimeout(() => {
                    group.style.opacity = '1';
                    group.style.transform = 'translateY(0)';
                }, 100);
            });
            
            // Anima o botão de submit
            const submitBtn = document.querySelector('.btn-submit');
            if (submitBtn) {
                setTimeout(() => {
                    submitBtn.style.transform = 'scale(1)';
                }, 400);
            }

            showStep(currentStep);
        });

        document.getElementById('multiForm').addEventListener('submit', async function(e) {
            document.querySelector('.form-container').setAttribute('aria-busy', 'true');
            e.preventDefault();
            
            submitBtn.disabled = true;
            submitBtn.innerHTML = `
                <svg width="18" height="18" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style="animation: rotate 1s linear infinite;">
                    <style>
                        @keyframes rotate { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
                    </style>
                    <path d="M12 2a1 1 0 0 1 1 1v3a1 1 0 1 1-2 0V3a1 1 0 0 1 1-1zm0 15a1 1 0 0 1 1 1v3a1 1 0 1 1-2 0v-3a1 1 0 0 1 1-1zm8.66-10a1 1 0 0 1-.366 1.366l-2.598 1.5a1 1 0 1 1-1-1.732l2.598-1.5A1 1 0 0 1 20.66 7zM7.67 14.5a1 1 0 0 1-.366 1.366l-2.598 1.5a1 1 0 1 1-1-1.732l2.598-1.5a1 1 0 0 1 1.366.366zM20.66 17a1 1 0 0 1-1.366.366l-2.598-1.5a1 1 0 1 1 1-1.732l2.598 1.5A1 1 0 0 1 20.66 17zM7.67 9.5a1 1 0 0 1-1.366.366l-2.598-1.5a1 1 0 1 1 1-1.732l2.598 1.5A1 1 0 0 1 7.67 9.5z" fill="currentColor"/>
                </svg>
                Enviando...
            `;
            
            try {
                const formData = new FormData(this);
                const response = await fetch('https://script.google.com/macros/s/AKfycbzHwIggVl6Sc-n9BcxJphpTknnYSmXXlkBzv2kPuGPb3ZehtCM8mwcA11-jNR8hy2PLDA/exec', {
                    method: 'POST',
                    body: formData
                });
                
                const result = await response.text();
                console.log(result);
                
                if (response.ok) {
                    const successMsg = `
                        <div class="success-message">
                            <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" stroke="var(--success-color)" stroke-width="2" stroke-linecap="round"/>
                                <path d="M22 4L12 14.01l-3-3" stroke="var(--success-color)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                            </svg>
                            <h3 style="color: var(--success-color); margin-bottom: 10px;">Pedido realizado com sucesso!</h3>
                            <p>Tudo certo! Agora é só aguardar — a confirmação do seu cadastro será enviada pelo WhatsApp em breve.</p>
                            <button onclick="window.location.reload()" style="margin-top: 20px; padding: 10px 20px; background: var(--primary-color); color: white; border: none; border-radius: 6px; cursor: pointer;">
                                Novo Cadastro
                            </button>
                        </div>
                    `;
                    document.querySelector('.form-container').innerHTML = successMsg;
                } else {
                    throw new Error('Erro ao enviar formulário');
                }
            } catch (error) {
                const loaderId = tipoEndereco === 'entrega' ? 'cep-loader' : 'cepCobranca-loader';
                const loaderElement = document.getElementById(loaderId);
                if(loaderElement) loaderElement.style.display = 'none';
                console.error('Erro:', error);
                alert('Erro ao enviar formulário. Por favor, tente novamente.');
                submitBtn.innerHTML = `
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M20 6L9 17L4 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                    Enviar Cadastro
                `;
                submitBtn.disabled = false;
            } finally {
                document.querySelector('.form-container').setAttribute('aria-busy', 'false');
            }
        });