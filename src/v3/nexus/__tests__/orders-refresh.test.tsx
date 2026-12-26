import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { OrdersScreen } from '../screens/Orders';
import { ApiError } from '../../api/NavigatorAdapter';

describe('A2 — erro offline em Minhas entregas persiste com Tentar novamente e some quando o erro é limpo', () => {
    const baseOrder = {
        order_id: 'o1',
        numero: 'PED-1',
        cliente_nome: 'Cliente',
        endereco_entrega: 'Rua A',
        status: 'em_rota',
    };
    it('com erro e lista existente mostra o aviso e o botão Tentar novamente', () => {
        const html = renderToStaticMarkup(
            <OrdersScreen orders={[baseOrder]} loading={false} error={new ApiError('Sem conexão', undefined, true)} refresh={() => undefined} onOpenOrder={() => undefined} />
        );
        expect(html).toContain('Não foi possível atualizar a lista agora');
        expect(html).toContain('Tentar novamente');
        expect(html).toContain('data-testid="orders-refresh-retry"');
    });
    it('sem erro o aviso some sem depender de recarregar a página', () => {
        const html = renderToStaticMarkup(<OrdersScreen orders={[baseOrder]} loading={false} error={null} refresh={() => undefined} onOpenOrder={() => undefined} />);
        expect(html).not.toContain('Não foi possível atualizar a lista agora');
        expect(html).not.toContain('orders-refresh-error');
    });
});
